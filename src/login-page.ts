import type { Languages } from '../contracts/languages.ts'
// Same-origin owner authentication stays on the private engine, separate from the public reader.
function flight() {
  const waves = Array.from({ length: 90 }, (_, i) => {
    const y = 520 + i * 5.8
    return `<path d="M-50 ${y + 75 * Math.sin(i / 20)} C195 ${y - 190 + i * 3} 395 ${y + 222 - i * 2.1} 850 ${y - 80 + Math.sin(i / 12) * 63}"/>`
  }).join('')
  return `<svg class="flight" viewBox="0 0 800 1040" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2=".24" y2="1"><stop stop-color="#122760"/><stop offset=".57" stop-color="#344fa6"/><stop offset=".86" stop-color="#6e92dc"/><stop offset="1" stop-color="#b7d5eb"/></linearGradient>
      <linearGradient id="sun" x2=".15" y2="1"><stop stop-color="#ffebac"/><stop offset="1" stop-color="#ff8c59"/></linearGradient>
      <linearGradient id="wing" x2=".4" y2="1"><stop stop-color="#fffcea"/><stop offset="1" stop-color="#ffeac0"/></linearGradient>
      <linearGradient id="fold" x2=".6" y2=".76"><stop stop-color="#fff9e2"/><stop offset="1" stop-color="#93b5e4"/></linearGradient>
      <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".62" numOctaves="3" stitchTiles="stitch"/></filter>
    </defs>
    <rect width="800" height="1040" fill="url(#sky)"/>
    <g fill="none" stroke="#c2dafe" stroke-opacity=".28">
      <circle cx="462" cy="461" r="235"/><circle cx="462" cy="461" r="244"/>
      <circle cx="462" cy="461" r="327"/><circle cx="462" cy="461" r="422"/>
      <path d="M0 461H800 M462 0V1040" stroke-dasharray="2 7"/>
    </g>
    <g fill="#fff7d9"><circle cx="159" cy="206" r="4"/><circle cx="590" cy="160" r="4"/><circle cx="120" cy="373" r="2"/><circle cx="708" cy="466" r="2.7"/><circle cx="330" cy="174" r="1.8"/><path d="M191 303l2 10 10 2-10 2-2 10-2-10-10-2 10-2zM626 223l2 9 9 2-9 2-2 9-2-9-9-2 9-2z"/></g>
    <circle cx="462" cy="461" r="179" fill="url(#sun)"/>
    <g fill="none" stroke="#fffcef" stroke-opacity=".37" stroke-width="1.2">${waves}</g>
    <path d="M0 726Q215 609 451 747T800 722V1040H0Z" fill="#284c91" opacity=".48"/>
    <path d="M0 839Q241 890 490 750T800 713V1040H0Z" fill="#193873" opacity=".68"/>
    <path d="M0 785Q135 715 470 884T800 887V1040H0Z" fill="#112957"/>
    <path d="M0 990Q125 921 422 906T800 808V1040H0Z" fill="#091c46"/>
    <g class="bird" transform="translate(24 8) rotate(-9 395 480)">
      <path d="M167 607 466 482 222 678 286 590Z" fill="#94b5eb"/>
      <path d="M299 531 62 616 321 570 477 483Z" fill="url(#wing)"/>
      <path d="M349 492 472 471 471 203Z" fill="#d1dbf3"/>
      <path d="M471 203 411 474 479 470Z" fill="#7c95cc"/>
      <path d="M371 514 223 209 478 463Z" fill="url(#wing)"/>
      <path d="M223 209 449 468 371 514Z" fill="url(#fold)"/>
      <path d="M297 547 479 459 574 408 649 428 557 436 462 522Z" fill="#fff9e7"/>
      <path d="M297 547 463 522 557 436Z" fill="url(#fold)"/>
      <path d="M297 547 436 503 210 674Z" fill="#f8eee4"/>
      <path d="M436 503 385 531 210 674Z" fill="#b9c8e6"/>
      <path d="M574 408 649 428 590 432Z" fill="#182e65"/>
    </g>
    <rect width="800" height="1040" filter="url(#paper)" opacity=".13"/>
  </svg>`
}
export function loginPage(enrolled: boolean, nonce: string, project: string, languages: Languages) {
  return String.raw`<!doctype html>
<html lang="${languages.language}" dir="${languages.language === 'fa' ? 'rtl' : 'ltr'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Inkd · Access</title>
<style nonce="${nonce}">
*{box-sizing:border-box}
:root{--ink:#12203e;--soft:#596578;--blue:#234bb3;--line:#dce0e7;--bg:#fcfbf8}
body{margin:0;color:var(--ink);background:var(--bg);font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
.shell{min-height:100svh;display:grid;grid-template-columns:52% 48%;padding:18px;direction:ltr}
.art{position:relative;overflow:hidden;border-radius:18px;background:#213b83;min-height:560px}
.flight{position:absolute;inset:0;width:100%;height:100%}
.panel{display:flex;flex-direction:column;padding:24px clamp(26px,4.3vw,84px) 21px;align-items:stretch;min-width:0}
header,footer,.line,.actions,.link,.brand,button,.status,.toggle{display:flex;align-items:center}
header,footer,.line{justify-content:space-between}
.brand{gap:7px;direction:ltr;font-size:27px;font-weight:720;letter-spacing:-1.35px}
.brand svg{width:106px;height:auto}
button,input{font:inherit;color:inherit}
button{appearance:none;background:none;border:none;cursor:pointer;padding:0;font-size:14px;font-weight:550;justify-content:center;gap:9px;color:var(--blue);transition:background .15s,color .15s}
button:disabled{opacity:.55;cursor:wait}
button:hover{color:#0b266f}
button:focus-visible,input:focus-visible{outline:3px solid #83a2ec;outline-offset:3px}
svg.ui{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}
#language{padding-inline:12px;border:1px solid #d7dce5;border-radius:30px;min-width:86px;height:36px;color:var(--ink);font-weight:500;background:#fff9}
#language svg{width:16px;height:16px}
main{display:flex;flex-direction:column;justify-content:center;margin:auto;width:100%;max-width:428px;padding:54px 0}
.status{gap:9px;font-size:12px;text-transform:uppercase;color:var(--blue);letter-spacing:.11em;font-weight:650;margin:0 0 16px}
.status:before{content:"";width:20px;height:1px;background:currentColor}
h1{font:normal clamp(41px,3.65vw,58px)/1.09 Georgia,"Times New Roman",serif;letter-spacing:-.043em;margin:0 0 16px;text-wrap:balance}
p{margin:0;color:var(--soft);text-wrap:pretty}
#desc{margin-bottom:29px;max-width:415px}
label,.line{font-size:14px;font-weight:600}
.field{position:relative;margin:8px 0 16px}
input,.primary,.secondary{width:100%;min-height:52px;border-radius:10px;font-size:16px}
input{padding:0 52px 0 15px;background:#fff;border:1px solid #c9cfdb;direction:ltr}
input::placeholder{color:#8791a3}
#eye{position:absolute;right:0;top:0;width:50px;height:52px;color:var(--soft)}
.primary{background:var(--blue);color:white;font-weight:550;box-shadow:0 2px 4px #1e377914}
.primary:hover{background:#17388c;color:white}
.secondary{border:1px solid #c9cfdb;margin:12px 0 0;color:var(--ink)}
.secondary:hover,#language:hover{background:#edf1f8}
#alt{margin:18px auto 0;font-weight:500}
#switch{border-top:1px solid var(--line);margin-top:30px;padding-top:23px;display:flex;gap:6px;align-items:center;justify-content:center;font-size:14px;flex-wrap:wrap}
#switch svg{width:16px;height:16px}
footer{font-size:12px;color:var(--soft);gap:10px}
footer span{display:flex;align-items:center;gap:7px}
footer svg.ui{width:15px;height:15px}
footer bdi{font:12px ui-monospace,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:45%}
#msg{font-size:14px;color:#98331c;margin-top:12px}
#msg:empty{display:none}
#output{font:14px/1.65 ui-monospace,monospace;overflow-wrap:anywhere;color:var(--ink);background:#edf1f8;padding:12px 14px;border-radius:9px;margin-bottom:15px;direction:ltr}
#hint{font-size:13px;margin:-2px 0 18px}
[hidden]{display:none!important}
[dir=rtl] .panel{direction:rtl}
[dir=rtl] .status{letter-spacing:0;font-size:14px}
[dir=rtl] h1{font-family:Tahoma,sans-serif;font-weight:600;font-size:clamp(32px,3vw,43px);line-height:1.5;letter-spacing:-.02em}
[dir=rtl] p{line-height:1.9}
[dir=rtl] .arrow{transform:scaleX(-1)}
@media(max-width:940px){.shell{grid-template-columns:57% 43%;padding:12px}.panel{padding:18px 32px 15px 20px}.brand{font-size:21px}.art{border-radius:13px}}
@media(max-width:760px){.shell{display:flex;flex-direction:column;padding:0;position:relative}.panel{display:contents}header,footer,main{width:min(87%,455px);margin:0 auto}header{padding:21px 0 18px;order:0}.art{order:1;width:min(87%,455px);height:clamp(124px,22svh,191px);margin:0 auto;min-height:0}.flight{height:202%;top:-38%}.bird{transform:translate(103px,72px) scale(.8);transform-origin:0 0}main{order:2;padding:32px 0 27px;flex:1;max-width:455px}footer{order:3;padding:12px 0 22px}.status{margin-bottom:12px;font-size:11px}h1{font-size:clamp(34px,9.1vw,45px);margin-bottom:13px}#desc{font-size:15px;margin-bottom:22px}.brand svg{width:31px;height:31px}#switch{margin-top:23px;padding-top:18px}#language{height:33px;min-width:75px}[dir=rtl] .panel>*{direction:rtl}}
@media(max-width:370px){header,footer,main,.art{width:90%}#switch{font-size:13px}.art{height:105px}}
</style></head>
<body>
<svg width="0" height="0" aria-hidden="true" hidden><defs>
<symbol id="globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/></symbol>
<symbol id="pass" viewBox="0 0 24 24"><circle cx="8" cy="7" r="4"/><path d="M2 20v-2a6 5 0 0 1 10-4M18 14v7m0-3h3"/><circle cx="18" cy="10.5" r="3.5"/></symbol>
<symbol id="view" viewBox="0 0 24 24"><path d="M2 12Q12-3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></symbol>
<symbol id="shield" viewBox="0 0 24 24"><path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6"/></symbol>
<symbol id="arrow" viewBox="0 0 24 24"><path d="M4 12h16m-6-6 6 6-6 6"/></symbol>
</defs></svg>
<div class="shell"><div class="panel">
<header><div class="brand"><svg viewBox="0 0 148 48" aria-label="Inkd" role="img"><path fill="#fb4a20" d="M40.9 2C26.6 5.8 4 14.4 4 29a16.5 16.5 0 0 0 33 0c0-6.5 1.1-13.1 6.9-25L24.8 26.4a5.55 5.55 0 1 1-2.6-2.2Z"/><path fill="#171715" fill-rule="evenodd" d="M55 16h8v25h-8zM54.5 8a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM67 16h7.7v3.2c1.6-2.5 4.3-3.9 7.9-3.9 6 0 9.2 3.9 9.2 10.4V41h-8V27.1c0-3.1-1.4-4.8-4.2-4.8-2.9 0-4.6 2-4.6 5.4V41h-8ZM95.5 5h8v19.8l8.1-8.8h9.4l-10.1 10.6L121.5 41h-9.6l-6.6-9.2-1.8 1.9V41h-8ZM137.8 5h8v36h-7.7v-3c-1.7 2.3-4.4 3.7-8 3.7-6.8 0-11.6-5.4-11.6-13.2s4.8-13.2 11.6-13.2c3.4 0 6.1 1.3 7.7 3.4ZM138 28.5c0-3.7-2.4-6.4-5.8-6.4s-5.7 2.7-5.7 6.4 2.3 6.4 5.7 6.4 5.8-2.7 5.8-6.4Z"/></svg></div>
<button id="language" type="button" ${languages.secondary ? '' : 'hidden'}><svg class="ui"><use href="#globe"/></svg><span id="langName">فارسی</span></button></header>
<main>
<div id="scope" class="status"></div>
<h1 id="title"></h1><p id="desc"></p>
<form id="form" autocomplete="off">
<div id="entry"><label for="code" id="label"></label>
<div class="field"><input id="code" type="password" autocomplete="off" spellcheck="false" maxlength="96" dir="ltr" required>
<button type="button" id="eye" aria-pressed="false"><svg class="ui"><use href="#view"/></svg></button></div></div>
<div id="output" hidden></div><p id="hint" hidden></p>
<button type="submit" class="primary" id="action"><svg class="ui"><use href="#pass" id="icon"/></svg><span id="button"></span></button>
<button type="button" class="secondary" id="secondary" hidden></button>
<button type="button" class="secondary" id="backup" hidden></button>
<p id="msg" role="status" aria-live="polite"></p>
<button type="button" id="alt" hidden></button>
</form>
<div id="switch"><p id="question"></p><button id="other"><span id="mode"></span><svg class="ui arrow"><use href="#arrow"/></svg></button></div>
</main>
<footer><span><svg class="ui"><use href="#shield"/></svg><span id="secure"></span></span><bdi>${project}</bdi></footer>
</div><div class="art">${flight()}</div></div>
<script nonce="${nonce}">
'use strict'
const $=id=>document.getElementById(id)
let fa=(${Boolean(languages.secondary)} && new URLSearchParams(location.search).get('lang')||'${languages.language}')==='fa'
let enrolled=${enrolled}
const initial=()=>enrolled?'login':'setup'
let mode=location.hash==='#agent'?'agent':initial()
let session=null,agent=null,waiting=false,pendingKey=null
const tr=(en,ir)=>fa?ir:en
function render(){
 document.documentElement.lang=fa?'fa':'en'
 document.documentElement.dir=fa?'rtl':'ltr'
 const data={
 backup:[tr('Save a recovery key','ذخیرهٔ کلید بازیابی'),tr('A recovery key is already active. Save a new one to a private vault before replacing it. Anyone with this key can replace your passkey.','یک کلید بازیابی فعال است. پیش از جایگزینی، کلید تازه را در جایی امن ذخیره کنید. هرکس کلید را داشته باشد می‌تواند کلید عبور شما را عوض کند.'),tr('Download a new key','دریافت کلید جدید')],
 rekey:[tr('Activate your key','فعال‌سازی کلید'),tr('Check that the file was saved. Confirm with your passkey to activate it, invalidate the previous key and start a fresh owner session.','مطمئن شوید فایل ذخیره شده است. با تأیید کلید عبور، کلید جدید فعال و کلید قبلی باطل می‌شود و نشست تازه‌ای شروع خواهد شد.'),tr('Saved · Activate with passkey','ذخیره شد، فعال‌سازی با کلید عبور')],
 setup:[tr('Set up your passkey','ساخت کلید عبور'),tr('Enter the one-time code from your setup file. Use your device to verify your identity and sign in.','کد یک‌بارمصرف فایل راه‌اندازی را وارد کنید. سپس با دستگاه خود هویتتان را تأیید کنید.'),tr('Create passkey','ساخت کلید عبور')],
 login:[tr('Welcome back','خوش آمدید'),tr('Use your passkey to start a 15-minute owner session for this publication. Signing in ends your previous session.','برای دسترسی ۱۵ دقیقه‌ای مدیر با کلید عبور وارد شوید. با ورود تازه، نشست قبلی پایان می‌یابد.'),tr('Sign in with a passkey','ورود با کلید عبور')],
 recover:[tr('Recover access','بازیابی دسترسی'),tr('Enter your offline recovery code to replace the passkey. This ends the previous session and revokes all agent keys.','کد بازیابی را وارد کنید تا کلید عبورتان عوض شود. همهٔ کلیدهای دستیارها و نشست قبلی باطل می‌شوند.'),tr('Replace passkey and revoke keys','تعویض کلید عبور و لغو دسترسی‌ها')],
 owner:[tr('You’re signed in','وارد شدید'),tr('Copy the owner token into your trusted MCP client’s secret store. Never paste it into a chat.','توکن مدیر را در مخزن امن کارخواه MCP قرار دهید. آن را در گفت‌وگو نفرستید.'),tr('Copy owner token','کپی توکن مدیر')],
 agent:[tr('Create an agent key','ساخت کلید دستیار'),tr('Generate a private token on this device. The owner chooses its permissions and expiry using only its public fingerprint.','توکنی خصوصی روی همین دستگاه بسازید. مدیر با اثر انگشت عمومی آن سطح دسترسی و زمان پایان را تعیین می‌کند.'),tr('Generate key','ساخت کلید')],
 key:[tr('Your agent key','کلید دستیار شما'),tr('Save the private token in your MCP client now. Send only the fingerprint below to the owner for approval.','توکن خصوصی را اکنون در کارخواه MCP ذخیره کنید. فقط اثر انگشت زیر را برای تأیید به مدیر بفرستید.'),tr('Copy private token','کپی توکن خصوصی')]
 }[mode]
 const isAgent=mode==='key'||mode==='agent', isCode=mode==='setup'||mode==='recover'
 $('scope').textContent=isAgent?tr('Agent access','دسترسی دستیار'):tr('Owner access','دسترسی مدیر')
 $('title').textContent=data[0];document.title=data[0]+' · Inkd'
 $('desc').textContent=data[1];$('button').textContent=data[2]
 $('langName').textContent=tr('فارسی','English');$('secure').textContent=tr('Private workspace','فضای کار خصوصی')
 $('entry').hidden=!isCode;$('code').disabled=!isCode
 $('label').textContent=mode==='setup'?tr('Setup code','کد راه‌اندازی'):tr('Recovery code','کد بازیابی')
 $('eye').ariaLabel=tr('Show or hide code','نمایش یا پنهان کردن کد')
 $('code').placeholder=mode==='setup'?'inkd_setup_••••••••':'inkd_recover_••••••••'
 $('icon').setAttribute('href',mode==='owner'||isAgent?'#shield':'#pass')
 $('output').hidden=mode!=='key'&&mode!=='owner'
 $('output').textContent=mode==='key'?agent.fingerprint:mode==='owner'?location.origin+'/mcp':''
 $('hint').hidden=$('output').hidden
 $('hint').textContent=mode==='key'?tr('This token disappears when you leave this page.','با بستن این صفحه دیگر به توکن دسترسی ندارید.'):mode==='owner'?tr('Session expires at ','پایان نشست در ')+new Date(session.expires*1000).toLocaleTimeString(fa?'fa-IR':'en-GB'):''
 const replacing=mode==='rekey'||mode==='backup'
 $('alt').hidden=!['login','recover','owner','backup','rekey'].includes(mode)
 $('alt').textContent=replacing?tr('Cancel and keep my previous key','انصراف و حفظ کلید قبلی'):mode==='login'?tr('Lost your passkey?','کلید عبور را گم کرده‌اید؟'):mode==='owner'?tr('Sign out and invalidate token','خروج و ابطال توکن'):tr('Return to sign in','بازگشت به ورود')
 $('secondary').hidden=mode!=='key'&&!(mode==='owner'&&session?.recovery)
 $('secondary').textContent=mode==='key'?tr('Copy public fingerprint','کپی اثر انگشت عمومی'):tr('Save new recovery code · copy once','ذخیرهٔ کد بازیابی جدید · کپی یک‌باره')
 $('backup').hidden=mode!=='owner'&&mode!=='rekey'
 $('backup').textContent=mode==='rekey'?tr('Download again','دریافت دوباره'):session?.recovery?tr('Download replacement recovery key','دریافت کلید بازیابی جایگزین'):tr('Replace recovery key','جایگزینی کلید بازیابی')
 $('switch').hidden=mode==='owner'||replacing
 $('question').textContent=isAgent?tr('Publication owner?','مدیر نشریه هستید؟'):tr('Connecting an agent?','اتصال دستیار؟')
 $('mode').textContent=isAgent?tr('Owner access','ورود مدیر'):tr('Create an agent key','ساخت کلید دستیار')
 $('msg').textContent=''
}
function go(next){
 $('code').value='';$('code').type='password';$('eye').setAttribute('aria-pressed','false')
 if(next!=='key')agent=null
 if(!['owner','backup','rekey'].includes(next))session=null
 if(next!=='rekey')pendingKey=null
 mode=next;render()
}
async function send(path,input,token){
 const headers={'Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 const r=await fetch('/admin/'+path,{method:'POST',headers,body:JSON.stringify(input),redirect:'error',credentials:'omit'})
 if(!r.ok)throw Error('Denied')
 return r.json()
}
async function copy(value){
 try{await navigator.clipboard.writeText(value);$('msg').textContent=tr('Copied to clipboard.','کپی شد.');return true}
 catch{$('msg').textContent=tr('Allow clipboard access and try again.','اجازهٔ دسترسی به کلیپ‌بورد را بدهید.');return false}
}
function downloadKey(code){
 const link=document.createElement('a')
 link.download='inkd-'+location.hostname+'-recovery-'+Date.now()+'.txt'
 const url=URL.createObjectURL(new Blob([code+'\n'],{type:'text/plain'}))
 link.href=url;document.body.appendChild(link);link.click();link.remove()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
$('backup').onclick=()=>{
 if(mode==='rekey')return downloadKey(pendingKey)
 if(session?.recovery){downloadKey(session.recovery);return}
 go('backup')
}
$('form').onsubmit=async event=>{
 event.preventDefault()
 if(waiting)return
 if(mode==='owner')return copy(session.token)
 if(mode==='backup'){
   const random=crypto.getRandomValues(new Uint8Array(32))
   pendingKey='inkd_recover_'+btoa(String.fromCharCode(...random)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
   downloadKey(pendingKey);go('rekey');return
 }
 if(mode==='key')return copy(agent.token)
 if(mode==='agent'){
   const random=crypto.getRandomValues(new Uint8Array(32))
   const token='inkd_agent_'+btoa(String.fromCharCode(...random)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
   agent={token,fingerprint:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')}
   return go('key')
 }
 if(!window.isSecureContext||!window.PublicKeyCredential?.parseRequestOptionsFromJSON||!window.PublicKeyCredential?.parseCreationOptionsFromJSON){
   $('msg').textContent=tr('Use a current passkey-enabled browser on HTTPS or localhost.','از مرورگر جدید با پشتیبانی کلید عبور روی HTTPS یا localhost استفاده کنید.');return
 }
 const input={purpose:mode,code:$('code').value.trim()}
 waiting=true;document.querySelectorAll('button').forEach(b=>b.disabled=true)
 $('msg').textContent=tr('Waiting for verification…','در انتظار تأیید…')
 try{
  if(mode==='rekey'){
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pendingKey))
    input.recoveryHash=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
  }
  const options=await send('start',input)
  const credential=(mode==='login'||mode==='rekey')?
   await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(options)}):
   await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(options)})
  session=await send('finish',{...input,challenge:options.challenge,response:credential.toJSON()})
  enrolled=true;go('owner')
  if(input.purpose==='rekey')$('msg').textContent=tr('Your saved recovery key is active. Copy your new owner token.','کلید بازیابی ذخیره‌شده فعال است. توکن جدید مدیر را کپی کنید.')
 }catch{
  $('msg').textContent=tr('Couldn’t verify. Check your code or passkey and try again.','تأیید انجام نشد. کد یا کلید عبور خود را بررسی و دوباره تلاش کنید.')
 }finally{waiting=false;document.querySelectorAll('button').forEach(b=>b.disabled=false)}
}
$('eye').onclick=()=>{const shown=$('code').type==='text';$('code').type=shown?'password':'text';$('eye').setAttribute('aria-pressed',String(!shown))}
$('language').onclick=()=>{fa=!fa;render()}
$('other').onclick=()=>go(mode==='agent'||mode==='key'?initial():'agent')
$('secondary').onclick=async()=>{
 if(mode==='key')return copy(agent.fingerprint)
 if(mode==='owner'&&session?.recovery&&await copy(session.recovery)){session.recovery=null;render();$('msg').textContent=tr('Recovery key copied. Store it offline.','کلید بازیابی کپی شد. آن را آفلاین نگه دارید.')}
}
$('alt').onclick=async()=>{
 if(mode==='backup'||mode==='rekey')return go('owner')
 if(mode==='owner'){
   try{await send('logout',{},session.token)}catch{$('msg').textContent=tr('Sign out failed. Try again.','خروج ناموفق بود. دوباره تلاش کنید.');return}
 }
 go(mode==='login'?'recover':'login')
}
setInterval(()=>{if(session&&session.expires*1000<=Date.now())go('login')},1000)
window.addEventListener('pagehide',()=>go(initial()))
render()
</script></body></html>`
}
