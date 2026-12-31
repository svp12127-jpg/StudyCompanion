export function makeLoop(ctx:AudioContext,name:string){
 const rate=ctx.sampleRate
 const buffer=ctx.createBuffer(1,rate*12,rate)
 const samples=buffer.getChannelData(0)
 const chords=[[196,246.94,293.66,369.99],[164.81,196,246.94,293.66],[130.81,164.81,196,246.94],[146.83,185,220,293.66]]
 let last=0
 for(let i=0;i<samples.length;i++){
  const t=i/rate
  if(name==='Soft keys'){
   const beat=t%3
   const chord=chords[Math.floor(t/3)]
   for(let j=0;j<chord.length;j++){
    const age=beat-j*.34
    if(age>0)samples[i]+=.17*Math.sin(2*Math.PI*chord[j]*age)*Math.exp(-1.8*age)*Math.min(1,age*50,(3-beat)*8)
   }
  }else{
   const white=Math.random()*2-1
   last=.97*last+.03*white
   samples[i]=name==='Rain'?white*.13+last*.6:last*(.7+.4*Math.cos(t*Math.PI/3))
  }
 }
 const source=ctx.createBufferSource()
 source.buffer=buffer;source.loop=true
 return source
}
