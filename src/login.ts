import type { Languages } from '../contracts/languages.ts'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { z } from 'zod'
import { hash, secret } from './access.ts'
import type { AccessConfig } from '../contracts/access.ts'
import type { Database } from './database.ts'
import { loginPage } from './login-page.ts'

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'publickey-credentials-create=(self), publickey-credentials-get=(self)',
}
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers })
const denied = () => reply({ error: 'Request denied' }, 403)
type Owner = {
  credential: string
  public_key: string
  counter: number
  recovery_hash: string
  generation: number
}
const requestBody = z.strictObject({
  purpose: z.enum(['setup', 'login', 'recover', 'rekey']),
  recoveryHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  code: z.string().max(96).optional(),
  challenge: z.string().max(160).optional(),
  response: z.record(z.string(), z.unknown()).optional(),
})
// Anyone can start a sign-in, so its challenge is signed instead of stored. Stored challenges would let
// anonymous requests fill the table and lock the owner out. Every successful sign-in raises the owner's
// generation, which makes a used challenge worthless.
const challengeBytes = 52
async function challengeKey(cfg: AccessConfig) {
  const secret = new TextEncoder().encode(cfg.setupHash + cfg.recoveryHash)
  return crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}
function challengeData(cfg: AccessConfig, operation: string, generation: number, nonce: Uint8Array) {
  const context = new TextEncoder().encode([cfg.project, operation, generation, ''].join('|'))
  const data = new Uint8Array(context.length + nonce.length)
  data.set(context)
  data.set(nonce, context.length)
  return data
}
async function signChallenge(cfg: AccessConfig, operation: string, generation: number, expires: number) {
  const challenge = new Uint8Array(challengeBytes)
  crypto.getRandomValues(challenge.subarray(0, 16))
  new DataView(challenge.buffer).setUint32(16, expires)
  const data = challengeData(cfg, operation, generation, challenge.subarray(0, 20))
  challenge.set(new Uint8Array(await crypto.subtle.sign('HMAC', await challengeKey(cfg), data)), 20)
  return challenge
}
async function validChallenge(
  cfg: AccessConfig,
  operation: string,
  generation: number,
  now: number,
  value: string,
) {
  const challenge = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
  )
  if (challenge.length !== challengeBytes) return false
  if (new DataView(challenge.buffer).getUint32(16) <= now) return false
  const data = challengeData(cfg, operation, generation, challenge.subarray(0, 20))
  return crypto.subtle.verify('HMAC', await challengeKey(cfg), challenge.subarray(20), data)
}
export async function login(request: Request, db: Database, cfg: AccessConfig, languages: Languages) {
  const { origin, project } = cfg
  const target = new URL(origin)
  const url = new URL(request.url)
  if (request.method === 'GET' && url.pathname === '/admin') {
    if (url.host !== target.host) return Response.redirect(origin + '/admin', 302)
    const nonce = secret('')
    const enrolled = !!(await db
      .prepare('SELECT 1 FROM access_owners WHERE project=?')
      .bind(project)
      .first())
    return new Response(loginPage(enrolled, nonce, project, languages), {
      headers: {
        ...headers,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'`,
      },
    })
  }
  if (
    request.method !== 'POST' ||
    url.host !== target.host ||
    request.headers.get('Origin') !== origin ||
    !['/admin/start', '/admin/finish', '/admin/logout'].includes(url.pathname) ||
    request.headers.get('Content-Type')?.split(';')[0] !== 'application/json'
  )
    return denied()
  try {
    if (url.pathname === '/admin/logout') {
      const token = request.headers.get('Authorization')?.match(/^Bearer (inkd_owner_[\w-]{43})$/)?.[1]
      if (!token) return denied()
      await db
        .prepare(
          'UPDATE access_owners SET session_hash=NULL,expires=0,generation=generation+1 WHERE project=? AND session_hash=?',
        )
        .bind(project, await hash(token))
        .run()
      return reply({ signedOut: true })
    }
    if (Number(request.headers.get('Content-Length')) > 65536) return denied()
    const reader = request.body?.getReader()
    if (!reader) return denied()
    let text = '',
      length = 0
    const decoder = new TextDecoder()
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if ((length += value.length) > 65536) {
        await reader.cancel()
        return denied()
      }
      text += decoder.decode(value, { stream: true })
    }
    const body = requestBody.parse(JSON.parse(text + decoder.decode()))
    const { purpose, code, challenge, response } = body
    const owner = await db
      .prepare(
        'SELECT credential,public_key,counter,recovery_hash,generation FROM access_owners WHERE project=?',
      )
      .bind(project)
      .first<Owner>()
    const now = Math.floor(Date.now() / 1000)
    if (
      purpose === 'setup'
        ? owner || cfg.setupExpires <= now || !code || (await hash(code)) !== cfg.setupHash
        : !owner || (purpose === 'recover' && (!code || (await hash(code)) !== owner.recovery_hash))
    )
      return denied()
    const replacing = purpose === 'rekey'
    if (replacing !== !!body.recoveryHash) return denied()
    // Bind this challenge to the exact digest of the key saved by the operator.
    const operation = replacing ? 'rekey-' + body.recoveryHash : purpose
    const generation = owner?.generation ?? 0
    const rpID = target.hostname
    const signingIn = purpose === 'login' || replacing
    if (url.pathname === '/admin/start') {
      if (signingIn)
        return reply(
          await generateAuthenticationOptions({
            rpID,
            challenge: await signChallenge(cfg, operation, generation, now + 180),
            userVerification: 'required',
            timeout: 120000,
            allowCredentials: [{ id: owner!.credential }],
          }),
        )
      // Setup and recovery already required a valid private code to get this far.
      const options = await generateRegistrationOptions({
        rpID,
        rpName: 'Inkd',
        userName: 'owner@' + project,
        userDisplayName: 'Owner · ' + project,
        timeout: 120000,
        attestationType: 'none',
        supportedAlgorithmIDs: [-7, -257],
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        excludeCredentials: owner ? [{ id: owner.credential }] : [],
      })
      await db.prepare('DELETE FROM access_challenges WHERE expires<=unixepoch()').bind().run()
      const result = await db
        .prepare(
          `INSERT INTO access_challenges(challenge,project,purpose,generation,expires)
        SELECT ?,?,?,?,unixepoch()+180 WHERE (SELECT count(*) FROM access_challenges WHERE project=?)<256`,
        )
        .bind(options.challenge, project, operation, generation, project)
        .run()
      if (!result.meta.changes) return reply({ error: 'Try again shortly' }, 429)
      return reply(options)
    }
    if (!challenge || !response) return denied()
    if (signingIn) {
      if (!(await validChallenge(cfg, operation, generation, now, challenge))) return denied()
    } else {
      const take = await db
        .prepare(
          `DELETE FROM access_challenges WHERE challenge=? AND project=? AND purpose=?
         AND generation=? AND expires>unixepoch()`,
        )
        .bind(challenge, project, operation, generation)
        .run()
      if (!take.meta.changes) return denied()
    }
    const common = {
      expectedOrigin: origin,
      expectedRPID: rpID,
      expectedChallenge: challenge,
      requireUserVerification: true,
    }
    const token = secret('inkd_owner_')
    const digest = await hash(token)
    const expires = now + 900
    let recovery: string | undefined
    if (signingIn && owner) {
      if (response.id !== owner.credential) return denied()
      const verification = await verifyAuthenticationResponse({
        ...common,
        response: response as unknown as Parameters<typeof verifyAuthenticationResponse>[0]['response'],
        credential: {
          id: owner.credential,
          publicKey: Uint8Array.from(atob(owner.public_key), (c) => c.charCodeAt(0)),
          counter: owner.counter,
        },
      })
      if (!verification.verified || !verification.authenticationInfo.userVerified) return denied()
      const updated = await db
        .prepare(
          `UPDATE access_owners SET counter=?,session_hash=?,expires=?,recovery_hash=coalesce(?,recovery_hash),generation=generation+1
        WHERE project=? AND generation=? AND credential=?`,
        )
        .bind(
          verification.authenticationInfo.newCounter,
          digest,
          expires,
          body.recoveryHash ?? null,
          project,
          generation,
          owner.credential,
        )
        .run()
      if (!updated.meta.changes) return denied()
    } else {
      const verification = await verifyRegistrationResponse({
        ...common,
        response: response as unknown as Parameters<typeof verifyRegistrationResponse>[0]['response'],
      })
      if (!verification.verified || !verification.registrationInfo?.userVerified) return denied()
      const { id, publicKey, counter } = verification.registrationInfo.credential
      const publicData = btoa(String.fromCharCode(...publicKey))
      if (purpose === 'recover' && owner) {
        if (owner.credential === id) return denied()
        recovery = secret('inkd_recover_')
        const updated = await db
          .prepare(
            `UPDATE access_owners SET credential=?,public_key=?,counter=?,session_hash=?,expires=?,recovery_hash=?,generation=generation+1
          WHERE project=? AND generation=? AND recovery_hash=?`,
          )
          .bind(
            id,
            publicData,
            counter,
            digest,
            expires,
            await hash(recovery),
            project,
            generation,
            owner.recovery_hash,
          )
          .run()
        if (!updated.meta.changes) return denied()
      } else if (purpose === 'setup' && !owner) {
        const created = await db
          .prepare(
            `INSERT OR IGNORE INTO access_owners(project,credential,public_key,counter,session_hash,expires,recovery_hash)
          VALUES(?,?,?,?,?,?,?)`,
          )
          .bind(project, id, publicData, counter, digest, expires, cfg.recoveryHash)
          .run()
        if (!created.meta.changes) return denied()
      } else return denied()
    }
    return reply({ token, expires, recovery })
  } catch {
    return denied()
  }
}
