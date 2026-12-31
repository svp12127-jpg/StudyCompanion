// Choose the task before applying general subject preferences.
export function tutorTask(question:string){
  const q=question.trim()
  if(/^(?:please\s+)?(?:quiz me|test me|ask me (?:a |one )?question)\b/i.test(q)&&!(/\d+|questions\b/i.test(q)))
    return 'Ask one focused question and wait for the student. No hints or answer unless requested.'
  if(/\b(?:give|send|show|ask|create|generate|write|make|suggest|provide|want|need)\b.{0,55}\b(?:questions?|mcqs?|problems?|exercises?)\b/i.test(q)||/^(?:practice )?(?:questions|mcqs|problems|exercises)[!.?]*$/i.test(q)){
    return 'Give only numbered practice questions on the current topic. Respect the requested count and format. Default to three for a plural request and one for a singular request. No introduction, worked examples, solutions, hints or answer key unless explicitly requested. End after the last item.'
  }
  if(/^(?:another example|one more example)[.!?]*$/i.test(q))
    return 'Give exactly one new example of the last concept. Preserve the relevant schema or notation. If the previous turn offered options, follow the chosen one. No recap or new topic.'
  if(/\b(?:trace|tracing)\b/i.test(q))
    return 'Trace just the requested operation on the relevant example. Use one small input, the essential steps and the result. Stop there. Do not add other topics or exercises.'
  return ''
}

export function cleanOpener(text:string){
  return text.replace(/^\s*(?:hello|hi|hey)[!., ]*\r?\n+\s*(?=\S)/i,'')
}
