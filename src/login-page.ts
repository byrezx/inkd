import { cmsVersion } from '../contracts/mcp.ts'
import { landscape } from './landscape.ts'

// The private engine serves this page without external scripts, fonts or network assets.
export function loginPage(enrolled: boolean, nonce: string, project: string, setupExpires: number) {
  return String.raw`<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Inkd · Access</title>
<style nonce="${nonce}">
*{box-sizing:border-box}
:root{--ink:#17242b;--soft:#586167;--line:#dbdfdf;--accent:#ba3b18;--paper:#fcfbf7}
body{margin:0;color:var(--ink);background:var(--paper);font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
.shell{display:grid;grid-template-columns:1fr 1fr;min-height:100svh;padding:16px}
.art{position:relative;overflow:hidden;border-radius:16px;background:#d9ded9}
.art svg{position:absolute;inset:0;width:100%;height:100%}
.panel{display:flex;flex-direction:column;padding:clamp(20px,3vw,48px) clamp(32px,5vw,90px);min-width:0}
header,footer,.row,.field,.label,button,.meta{display:flex;align-items:center;gap:9px}
footer,.label{justify-content:space-between}
header{gap:17px;min-width:0}
header svg{width:97px;flex:none}
header bdi{border-inline-start:1px solid #cdd0ce;padding-inline-start:17px;color:var(--soft);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:15px}
main{margin:auto;width:100%;max-width:410px;padding:56px 0;min-width:0}
.meta{font-size:11px;font-weight:650;letter-spacing:.13em;text-transform:uppercase;color:var(--accent);margin-bottom:16px}
.meta:before{content:"";width:23px;height:2px;background:#f04c24}
h1{font:normal clamp(40px,3.65vw,56px)/1.08 Georgia,"Times New Roman",serif;letter-spacing:-.045em;margin:0 0 14px;text-wrap:balance;outline:0}
p{margin:0;color:var(--soft);text-wrap:pretty}
form{margin-top:30px}
button,input{font:inherit;color:inherit}
button{border:none;cursor:pointer;background:none;padding:0;font-weight:550;font-size:14px;justify-content:center;transition:background .15s,color .15s}
button:hover{color:var(--accent)}
button:disabled{opacity:.65;cursor:wait}
button:focus-visible,input:focus-visible{outline:3px solid #df703a;outline-offset:3px}
.ui{height:19px;width:19px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.label svg,footer svg.ui,#other svg{height:16px;width:16px}
label,.label{font-size:14px;font-weight:600}
.label button{font-size:13px;gap:6px;min-height:30px}
.field{position:relative;margin:7px 0 17px}
#code,.primary,.secondary{min-height:52px;width:100%;font-size:16px;border-radius:9px}
#code{border:1px solid #bdc4c4;background:#fff;padding:0 48px 0 16px;box-shadow:0 2px 3px #16272d06}
#code::placeholder{color:#757c7f}
#eye{position:absolute;inset-inline-end:0;width:48px;height:48px;color:var(--soft)}
[hidden]{display:none!important}
#eye[aria-pressed=false] .slash{display:none}
.primary{background:var(--ink);color:#fff;gap:11px;padding:10px 14px}
.primary:hover{background:#2b4350;color:white}
.primary svg{height:21px;width:21px}
.secondary{border:1px solid #bfc7c8;margin-top:12px;font-size:15px}
.secondary:hover{background:#f0f1ec;color:var(--ink)}
#alt{margin:16px auto 0;font-weight:500;min-height:30px}
#switch{border-top:1px solid var(--line);padding-top:22px;margin-top:32px;font-size:14px;gap:6px;justify-content:center;flex-wrap:wrap}
#other{gap:5px}
#msg{color:#a53619;font-size:14px;margin-top:15px}
#msg:empty{display:none}
#msg[data-ok]{color:#256148}
#details{margin-bottom:20px}
#box{padding:12px 14px;background:#eef0eb;border-radius:9px;gap:12px;justify-content:space-between;margin-top:8px}
#output{font:14px/1.55 ui-monospace,monospace;overflow-wrap:anywhere;white-space:pre-line}
#copy{height:32px;width:32px;flex:none}
#hint{font-size:14px;margin-top:10px}
footer{font-size:13px;color:var(--soft)}
footer bdi{font:12px ui-monospace,monospace}
@media(max-width:1000px){.shell{grid-template-columns:54% 46%;padding:12px}.panel{padding:24px 4vw}}
@media(max-width:760px){
 .shell{display:flex;flex-direction:column;padding:0}
 .panel{display:contents}
 header,footer,main,.art{width:min(88%,440px);margin-inline:auto}
 header{padding:23px 0;order:0}
 header svg{width:84px}
 .art{order:1;height:clamp(128px,23svh,220px);border-radius:12px}
 .art svg{height:144%;top:0}
 main{order:2;padding:34px 0;max-width:440px}
 footer{order:3;padding-bottom:22px}
 .meta{margin-bottom:12px}
 h1{font-size:clamp(34px,9vw,44px);margin-bottom:12px}
 form{margin-top:23px}
 #switch{margin-top:24px;padding-top:19px}
 #desc{font-size:15px}
}
@media(max-height:700px) and (max-width:760px){.art{height:104px}main{padding:24px 0}header{padding:16px 0}}
</style></head>
<body>
<svg aria-hidden="true" hidden><defs>
<symbol id="pass" viewBox="0 0 24 24"><circle cx="8" cy="7" r="4"/><path d="M2 20v-2a6 5 0 0 1 10-4M18 14v7m0-3h3"/><circle cx="18" cy="10.5" r="3.5"/></symbol>
<symbol id="file" viewBox="0 0 24 24"><path d="M2 8V6q0-2 2-2h5l2 3h8q2 0 2 2v2M2 8v10q0 2 2 2h15l3-9H5l-3 8"/></symbol>
<symbol id="clipboard" viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5q0-2-2-2H5Q3 3 3 5v8q0 2 2 2"/></symbol>
<symbol id="shield" viewBox="0 0 24 24"><path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6"/></symbol>
<symbol id="arrow" viewBox="0 0 24 24"><path d="M4 12h16m-6-6 6 6-6 6"/></symbol>
<symbol id="download" viewBox="0 0 24 24"><path d="M12 3v13m-5-5 5 5 5-5M3 16v5h18v-5"/></symbol>
</defs></svg>
<div class="shell"><div class="panel">
<header><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 148 48">
  <title>Inkd</title>
  <path fill="#fb4a20" d="M40.9 2C26.6 5.8 4 14.4 4 29a16.5 16.5 0 0 0 33 0c0-6.5 1.1-13.1 6.9-25L24.8 26.4a5.55 5.55 0 1 1-2.6-2.2Z"/>
  <path fill="#171715" fill-rule="evenodd" d="M55 16h8v25h-8zM54.5 8a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM67 16h7.7v3.2c1.6-2.5 4.3-3.9 7.9-3.9 6 0 9.2 3.9 9.2 10.4V41h-8V27.1c0-3.1-1.4-4.8-4.2-4.8-2.9 0-4.6 2-4.6 5.4V41h-8ZM95.5 5h8v19.8l8.1-8.8h9.4l-10.1 10.6L121.5 41h-9.6l-6.6-9.2-1.8 1.9V41h-8ZM137.8 5h8v36h-7.7v-3c-1.7 2.3-4.4 3.7-8 3.7-6.8 0-11.6-5.4-11.6-13.2s4.8-13.2 11.6-13.2c3.4 0 6.1 1.3 7.7 3.4ZM138 28.5c0-3.7-2.4-6.4-5.8-6.4s-5.7 2.7-5.7 6.4 2.3 6.4 5.7 6.4 5.8-2.7 5.8-6.4Z"/>
</svg><bdi>${project}</bdi></header>
<main>
<div class="meta" id="scope"></div>
<h1 id="title" tabindex="-1"></h1><p id="desc"></p>
<form id="form" autocomplete="off">
<div id="entry" hidden>
<div class="label"><label for="code" id="label"></label>
<input type="file" id="fileInput" hidden>
<button type="button" id="open"><svg class="ui"><use href="#file"/></svg>Open file</button></div>
<div class="field">
<input id="code" type="password" autocomplete="off" spellcheck="false" autocapitalize="none" maxlength="96" dir="ltr" aria-describedby="desc msg" required>
<button type="button" id="eye" aria-label="Show code" aria-pressed="false"><svg class="ui" viewBox="0 0 24 24"><path d="M2 12Q12-3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3l18 18"/></svg></button>
</div></div>
<div id="details" hidden>
<div id="caption" class="label"></div>
<div id="box" class="row"><code id="output" dir="ltr"></code><button type="button" id="copy" title="Copy MCP endpoint" aria-label="Copy MCP endpoint"><svg class="ui"><use href="#clipboard"/></svg></button></div>
<p id="hint"></p></div>
<button type="submit" class="primary" id="action"><svg class="ui"><use href="#pass" id="icon"/></svg><span id="button"></span></button>
<button type="button" class="secondary" id="secondary" hidden></button>
<p id="msg" role="status" aria-live="polite"></p>
<button type="button" id="alt" hidden></button>
</form>
<div id="switch" class="row" hidden><p id="question"></p><button id="other"><span id="mode"></span><svg class="ui"><use href="#arrow"/></svg></button></div>
<noscript>Enable JavaScript to use passkeys with Inkd.</noscript>
</main>
<footer><span class="row"><svg class="ui"><use href="#shield"/></svg>Private workspace</span><bdi>v${cmsVersion}</bdi></footer>
</div><div class="art">${landscape}</div></div>
<script nonce="${nonce}">
'use strict'
const $=id=>document.getElementById(id)
let enrolled=${enrolled}
const initial=()=>enrolled?'login':Date.now()>=${setupExpires}*1000?'expired':'setup'
let mode=location.hash==='#agent'?'agent':initial()
let session,agent,pendingKey,expiry,waiting=false
const local=location.hostname==='localhost'
function message(text,ok=false){
 $('msg').toggleAttribute('data-ok',ok)
 $('msg').textContent=text
}
function render(){
 const isAgent=mode==='key'||mode==='agent', isCode=mode==='setup'||mode==='recover'
 const isOwner=mode==='owner', isKey=mode==='key', replacing=mode==='rekey'||mode==='backup'
 const newKey=mode==='kit'&&session.recovery
 const step=mode==='setup'||mode==='expired'?1:mode==='kit'&&!newKey?2:0
 const [title,desc,action,icon]={
  setup:['Set up Inkd',
    'Find the .setup file listed in your terminal. Open it here or paste its code, then confirm on your device.',
    'Create passkey','pass'],
  expired:['Setup code expired',
    'Setup codes last 24 hours. Renew the code in your terminal, then restart the server or redeploy the Worker.',
    'Check again','arrow'],
  kit:newKey?['Save your new key',
    'This recovery key replaces your old one. Download it now and keep it offline. You can’t retrieve it later.',
    'Download recovery key','download']:
    ['Save your key',
    'Your passkey is ready. Move the recovery file created alongside your setup file to a secure offline location.',
    'Continue to workspace','arrow'],
  login:['Welcome back',
    'Sign in with your passkey for 15 minutes of owner access. This ends your previous session.',
    'Sign in with passkey','pass'],
  recover:['Recover access',
    'Use your recovery key to create a new passkey. This ends your previous session and revokes all agent keys.',
    'Replace passkey and revoke keys','pass'],
  owner:['You’re signed in',
    'Use the owner token at the hidden CLI prompt or in your MCP client’s secret store. Never paste it into chat.',
    'Copy owner token','clipboard'],
  backup:['Replace recovery key',
    'Download a new key and store it offline. Your current key will work until you activate the new one.',
    'Download new key','download'],
  rekey:['Activate your key',
    'Check that the file is saved. Confirm with your passkey to invalidate your old key and start a fresh session.',
    'Activate with passkey','pass'],
  agent:['Create an agent key',
    'Generate a private token on this device. The owner sets permissions and expiry using its public fingerprint.',
    'Generate key','shield'],
  key:['Your agent key',
    'Save the private token in your MCP client’s secret store. Send only the public fingerprint to the owner.',
    'Copy private token','clipboard']
 }[mode]
 $('scope').textContent=step?'Owner setup · Step '+step+' of 2':
   isAgent?'Agent access':'Owner access'
 $('title').textContent=title
 document.title=title+' · Inkd'
 $('desc').textContent=desc
 $('button').textContent=action
 $('icon').setAttribute('href','#'+icon)
 $('entry').hidden=!isCode
 $('code').disabled=!isCode
 $('label').textContent=mode==='setup'?'Setup code':'Recovery code'
 $('code').placeholder=mode==='setup'?'Paste setup code':'Paste recovery code'
 $('details').hidden=!(isOwner||isKey||mode==='expired'||step===2)
 $('caption').textContent=isOwner?'MCP endpoint':isKey?'Public fingerprint':
   mode==='expired'?'Renew setup':'Recovery file'
 $('output').textContent=isOwner?location.origin+'/mcp':isKey?agent.fingerprint:
   mode==='expired'?(local?'npx inkd key --renew-setup':'Node · npx inkd key --renew-setup\nCloudflare · npx inkd keys --renew-setup'):
   local?'access.json.recovery':'*.recovery'
 $('hint').textContent=isOwner?'Session expires at '+new Date(session.expires*1000).toLocaleTimeString('en-GB'):
   isKey?'The token disappears when you leave this screen.':
   step===2?'Anyone with this file can replace your passkey.':''
 $('copy').hidden=!isOwner
 $('alt').hidden=!newKey&&!['login','recover','owner','backup','rekey'].includes(mode)
 $('alt').textContent=newKey?'I’ve saved my key':replacing?'Cancel and keep current key':mode==='login'?'Recover access':
   isOwner?'Sign out and invalidate token':'Return to sign in'
 $('secondary').hidden=!(isKey||isOwner||mode==='rekey'||newKey)
 $('secondary').textContent=isKey?'Copy public fingerprint':mode==='rekey'?'Download again':
   newKey?'Copy recovery key once':'Replace recovery key'
 $('switch').hidden=!!session
 $('question').textContent=isAgent?'Publication owner?':'Connecting an agent?'
 $('mode').textContent=isAgent?'Owner access':'Create an agent key'
 message('')
}
function go(next){
 $('code').value=''
 $('code').type='password'
 $('eye').setAttribute('aria-pressed','false')
 if(next!=='key')agent=null
 if(!['owner','backup','rekey','kit'].includes(next)){
  clearTimeout(expiry)
  session=null
 }
 if(next!=='rekey')pendingKey=null
 mode=next
 render()
 $('title').focus({preventScroll:true})
}
async function send(path,input,token){
 const headers={'Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 const r=await fetch('/admin/'+path,{method:'POST',headers,body:JSON.stringify(input),redirect:'error',credentials:'omit'})
 if(!r.ok)throw Error('Denied')
 return r.json()
}
async function copy(value){
 try{
  await navigator.clipboard.writeText(value)
  message('Copied to clipboard.',true)
  return true
 }catch{message('Allow clipboard access and try again.')}
}
function downloadKey(code){
 const link=document.createElement('a')
 link.download='inkd-'+location.hostname+'-recovery-'+Date.now()+'.txt'
 const url=URL.createObjectURL(new Blob([code+'\n'],{type:'text/plain'}))
 link.href=url;document.body.appendChild(link);link.click();link.remove()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function secret(prefix){
 const random=crypto.getRandomValues(new Uint8Array(32))
 return prefix+btoa(String.fromCharCode(...random)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
}
async function fingerprint(value){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
function busy(value){
 waiting=value
 for(const button of document.querySelectorAll('button'))button.disabled=value
 $('code').readOnly=value
}
function expired(){
 if(!session||session.expires*1000>Date.now())return false
 go('login')
 message('Your session expired. Sign in again.')
 return true
}
$('form').onsubmit=async event=>{
 event.preventDefault()
 if(waiting||expired())return
 if(mode==='expired')return location.reload()
 if(mode==='owner')return copy(session.token)
 if(mode==='kit'){
  if(session.recovery)return downloadKey(session.recovery)
  return go('owner')
 }
 if(mode==='backup'){
  pendingKey=secret('inkd_recover_')
  downloadKey(pendingKey)
  return go('rekey')
 }
 if(mode==='key')return copy(agent.token)
 if(!window.isSecureContext||!crypto.subtle){
  message('Open this page on HTTPS or localhost.')
  return
 }
 if(mode==='agent'){
  const token=secret('inkd_agent_')
  const id=await fingerprint(token)
  if(mode==='agent'){agent={token,fingerprint:id};go('key')}
  return
 }
 if(!window.PublicKeyCredential?.parseRequestOptionsFromJSON||!window.PublicKeyCredential?.parseCreationOptionsFromJSON){
  message('Use a current browser with passkey support.')
  return
 }
 if(mode==='setup'&&initial()==='expired')return go('expired')
 const input={purpose:mode,code:$('code').value.trim()}
 busy(true)
 message('Waiting for verification…',true)
 try{
  if(mode==='rekey')input.recoveryHash=await fingerprint(pendingKey)
  const options=await send('start',input)
  const credential=(mode==='login'||mode==='rekey')?
   await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(options)}):
   await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(options)})
  session=await send('finish',{...input,challenge:options.challenge,response:credential.toJSON()})
  enrolled=true
  clearTimeout(expiry)
  expiry=setTimeout(expired,Math.max(0,session.expires*1000-Date.now()))
  go(input.purpose==='setup'||session.recovery?'kit':'owner')
  if(input.purpose==='rekey')message('New recovery key active. Copy your new owner token.',true)
 }catch(error){
  message(error.name==='NotAllowedError'?'Passkey request cancelled or timed out. Try again.':
   'Couldn’t verify. Check your code or passkey and try again.')
 }finally{busy(false)}
}
$('open').onclick=()=>$('fileInput').click()
$('fileInput').onchange=async event=>{
 const file=event.target.files[0]
 event.target.value=''
 if(!file)return
 const purpose=mode
 try{
  const code=file.size<=128?(await file.text()).trim():''
  if(purpose!==mode)return
  if(!code.startsWith('inkd_'+purpose+'_')||!/^inkd_(setup|recover)_[\w-]{43}$/.test(code))throw Error()
  $('code').type='password'
  $('eye').setAttribute('aria-pressed','false')
  $('code').value=code
  message('File loaded. Continue to verify on your device.',true)
 }catch{
  $('code').value=''
  message('Choose the matching setup or recovery file printed in your terminal.')
 }
}
$('eye').onclick=()=>{
 const shown=$('code').type==='text'
 $('code').type=shown?'password':'text'
 $('eye').setAttribute('aria-pressed',String(!shown))
}
$('other').onclick=()=>go(mode==='agent'||mode==='key'?initial():'agent')
$('copy').onclick=()=>copy($('output').textContent)
$('secondary').onclick=async()=>{
 if(expired())return
 if(mode==='key')return copy(agent.fingerprint)
 if(mode==='rekey')return downloadKey(pendingKey)
 if(mode==='kit'&&await copy(session.recovery)&&session){
  session.recovery=null
  go('owner')
  return message('Recovery key copied. Store it offline.',true)
 }
 if(mode==='owner')go('backup')
}
$('alt').onclick=async()=>{
 if(mode==='kit'){session.recovery=null;return go('owner')}
 if(mode==='backup'||mode==='rekey')return go('owner')
 if(mode==='owner'){
  busy(true)
  try{await send('logout',{},session.token)}
  catch{message('Sign out failed. Try again.');return}
  finally{busy(false)}
 }
 go(mode==='login'?'recover':'login')
}
window.addEventListener('pagehide',()=>go(initial()))
document.addEventListener('visibilitychange',expired)
render()
</script></body></html>`
}
