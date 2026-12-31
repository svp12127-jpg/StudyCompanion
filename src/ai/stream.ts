export async function readStream(response:Response,append:(delta:string)=>void){
      if (!response.body) throw new Error('The proxy returned no stream.')
      const reader = response.body.getReader(), decoder = new TextDecoder()
      let buffer = '', finished = false, received=false
      function event(block: string) {
        const data = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
        if (!data) return
        const item = JSON.parse(data) as { delta?: string; done?: boolean; error?: string }
        if (item.error) throw new Error(item.error)
        if(item.delta?.trim())received=true
        if(item.delta)append(item.delta)
        if (item.done) finished = true
      }
      while (true) {
        const part = await reader.read()
        buffer += decoder.decode(part.value, { stream: !part.done })
        let match: RegExpExecArray | null
        while ((match = /\r?\n\r?\n/.exec(buffer))) { event(buffer.slice(0, match.index)); buffer = buffer.slice(match.index + match[0].length) }
        if (part.done) break
      }
      if (buffer.trim()) event(buffer)
      if(!received)throw new Error('The provider returned no text. Test your model in Tutor.')
      if (!finished) throw new Error('The response was interrupted. Please try again.')
}
