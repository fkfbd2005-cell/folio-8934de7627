(async function(){
 'use strict'
 const form=document.getElementById('unlock'),button=form.querySelector('button'),message=form.querySelector('output')
 const input=document.getElementById('code'),remember=document.getElementById('remember')
 const param=location.hash.startsWith('#key=')?location.hash.slice(5):''
 if(param)history.replaceState(null,'',location.pathname)
 if(window.top!==window.self||!crypto.subtle){
  button.disabled=true;message.textContent='请通过安全连接在系统浏览器中打开。';return
 }
 const scope='study:'+location.pathname,token=scope+':access'
 const bytes=x=>new TextEncoder().encode(x)
 const from64=x=>Uint8Array.from(atob(x.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
 function to64(x){
  let data=''
  for(let i=0;i<x.length;i+=8192)data+=String.fromCharCode(...x.subarray(i,i+8192))
  return btoa(data)
 }
 async function unlock(code){
  const key=await crypto.subtle.importKey('raw',from64(code),'AES-GCM',false,['decrypt','encrypt'])
  const opts=(name,iv)=>({name:'AES-GCM',iv,additionalData:bytes(name)})
  async function open(name,data){
   const b=new Uint8Array(data)
   return crypto.subtle.decrypt(opts(name,b.subarray(0,12)),key,b.subarray(12))
  }
  async function seal(name,data){
   const iv=crypto.getRandomValues(new Uint8Array(12))
   const cipher=await crypto.subtle.encrypt(opts(name,iv),key,data)
   const buf=new Uint8Array(12+cipher.byteLength)
   buf.set(iv);buf.set(new Uint8Array(cipher),12);return buf
  }
  const json=buffer=>JSON.parse(new TextDecoder().decode(buffer))
  async function get(file){
   if(!/^[a-f0-9]{24}\.bin$/.test(file))throw Error('file')
   const response=await fetch('./'+file,{credentials:'omit',referrerPolicy:'no-referrer'})
   if(!response.ok)throw Error('fetch')
   return response.arrayBuffer()
  }
  const payload=json(await open('book',await get('4d01a9abde91d7019544edfb.bin')))
  const readProgress=async blob=>json(await open(scope,from64(blob)))
  const last=localStorage.getItem(scope)
  if(last){
   try{window.initialProgress=await readProgress(last)}
   catch{throw Error('records')}
  }
  window.PORTABLE=true
  window.LIBRARY=payload.data
  window.readProgress=readProgress
  let queue=Promise.resolve()
  window.saveProgress=text=>{
   const write=async()=>localStorage.setItem(scope,to64(await seal(scope,bytes(text))))
   queue=queue.then(write,write)
   return queue
  }
  window.sealDocument=async(id,file)=>{
   const header=bytes(file.type+'\n'),raw=new Uint8Array(await file.arrayBuffer())
   const all=new Uint8Array(header.length+raw.length)
   all.set(header);all.set(raw,header.length)
   return new Blob([await seal('attachment:'+id,all)])
  }
  window.openDocument=async(id,file)=>{
   if(!file)return
   const raw=new Uint8Array(await open('attachment:'+id,await file.arrayBuffer()))
   const n=raw.indexOf(10)
   return new Blob([raw.subarray(n+1)],{type:new TextDecoder().decode(raw.subarray(0,n))})
  }
  sessionStorage.setItem(token,code)
  window.isTrustedDevice=()=>localStorage.getItem(token)===code
  window.trustDevice=on=>on?localStorage.setItem(token,code):localStorage.removeItem(token)
  if(remember.checked)window.trustDevice(true)
  window.lockStudy=async()=>{
   await queue.catch(()=>{})
   sessionStorage.removeItem(token);localStorage.removeItem(token)
   location.replace(location.pathname+'?locked')
  }
  window.addEventListener('storage',ev=>{
   if(ev.key===token&&!ev.newValue){
    sessionStorage.removeItem(token)
    location.replace(location.pathname+'?locked')
   }
  })
  const urls=new Map()
  window.portableFile=path=>{
   const file=Object.hasOwn(payload.media,path)&&payload.media[path]
   if(!file)return Promise.reject(Error('此资源仅在本地版提供'))
   if(!urls.has(path))urls.set(path,get(file[0]).then(x=>open(path,x)).then(raw=>URL.createObjectURL(new Blob([raw],{type:file[1]}))).catch(()=>{
    urls.delete(path);throw Error('加载失败，请检查网络后重新打开')
   }))
   return urls.get(path)
  }
  document.querySelector('link[rel=icon]').href=payload.logo
  document.getElementById('cover').textContent=payload.css
  input.value=''
  document.body.innerHTML='<header id="header"></header><main id="page" tabindex="-1"></main><dialog id="dialog"></dialog><div id="toast" role="status" aria-live="polite"></div>'
  const script=document.createElement('script')
  script.src=URL.createObjectURL(new Blob([payload.js],{type:'text/javascript'}))
  script.onload=()=>URL.revokeObjectURL(script.src)
  document.body.append(script)
 }
 let saved=''
 try{saved=sessionStorage.getItem(token)||localStorage.getItem(token)||''}catch{}
 async function attempt(value){
  const code=value.trim().split('#key=').pop()
  button.disabled=true
  button.textContent='正在打开…'
  message.textContent=''
  try{
   if(!/^[A-Za-z0-9_-]{43}$/.test(code))throw Error('code')
   await unlock(code)
  }catch(error){
   message.textContent=error.message==='records'?'本机记录无法读取，请保留浏览器数据并核对入口。':
    error.name==='SecurityError'?'请允许浏览器使用本地存储。':
    error.name==='OperationError'||error.message==='code'?'无法解锁，请核对访问码。':'无法打开，请检查网络与浏览器存储权限后重试。'
   button.disabled=false;button.textContent='打开书签'
  }
 }
 form.addEventListener('submit',e=>{e.preventDefault();attempt(input.value)})
 window.addEventListener('hashchange',()=>{
  if(form.isConnected&&location.hash.startsWith('#key=')){
   const fragment=location.hash.slice(5)
   history.replaceState(null,'',location.pathname)
   attempt(fragment)
  }
 })
 if(param||saved)await attempt(param||saved)
})()
