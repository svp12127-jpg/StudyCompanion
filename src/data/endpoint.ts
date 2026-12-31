// Endpoints are persisted and exported. Never accept URL credentials or tokens.
export function safeEndpoint(value:string){
  if(!value)return true
  try{
    const url=new URL(value)
    return !url.username && !url.password && !/[?#]/.test(value) &&
      (url.protocol==='https:' || (url.protocol==='http:' &&
        ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))
  }catch{return false}
}
