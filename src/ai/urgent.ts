export function urgentSymptoms(text:string){
 return /\b(?:can(?:not|['’]?t| barely) (?:breathe|catch my breath)|struggling to breathe|chest (?:pain|pressure|tightness)|just (?:fainted|passed out)|gasping for (?:air|breath)|my chest (?:is|feels) (?:heavy|tight))\b/i.test(text) || /\b(?:i (?:can['’]?t|cannot|can barely) breathe|i(?:'m|’m| am) (?:gasping for air|choking|about to faint)|my chest (?:feels (?:heavy|tight)|hurts)|i (?:have|feel) (?:severe )?chest (?:pain|pressure))\b/i.test(text)
}
export const urgentHelp='Please tell someone nearby now and seek emergency medical help immediately. Don’t assume these symptoms are anxiety. If you’re in an exam, alert the invigilator. This app cannot assess you or call for help.'
