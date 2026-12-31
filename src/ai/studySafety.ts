import {urgentSymptoms,urgentHelp} from './urgent'
import {detectCrisisRisk,CRISIS_SUPPORT_MESSAGE} from './supportCompanion'

export function studySafety(text:string){
 if(detectCrisisRisk(text))return CRISIS_SUPPORT_MESSAGE
 if(urgentSymptoms(text))return urgentHelp
 if(/\b(?:i(?: am|['’]m| feel)? (?:panicking|anxious|terrified|scared|freaking out)|exam (?:fear|anxiety|panic)|panic attack|afraid (?:of failing|i['’]ll fail))\b/i.test(text))
 return 'You can pause here. Try noticing the floor under your feet and one sound around you. Choose “I’m overwhelmed” above for a private guided exercise. If this keeps interfering with sleep or studying, talk with a trusted adult, campus counsellor or doctor.'
}
