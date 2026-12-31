import type { SubjectDomain } from '../types'

export type SubjectProfile = {
  domain: SubjectDomain
  label: string
  teachingEmphasis: string[]
  flashcardSuitability: string
  tutorPersonaInstructions: string
}

export const subjectProfiles: Record<SubjectDomain, SubjectProfile> = {
  'abstract-algebra': {
    domain: 'abstract-algebra',
    label: 'Abstract Algebra',
    teachingEmphasis: [
      'Precise definitions and the intuition behind why they are defined that way',
      'Concrete examples and counterexamples (especially edge cases)',
      'Properties, theorems, and relationships between algebraic structures',
      'Proof construction: explain the purpose and strategy of each step rather than just presenting a finished proof',
    ],
    flashcardSuitability:
      'Useful for core definitions (group, subgroup, normal subgroup, homomorphism, kernel, ideal), but proof-heavy sections should focus on practice problems.',
    tutorPersonaInstructions:
      'Emphasise formal definitions, intuition, examples/counterexamples, and step-by-step proof strategy. Never skip why a proof step is chosen.',
  },
  dbms: {
    domain: 'dbms',
    label: 'Database Management Systems',
    teachingEmphasis: [
      'Conceptual explanations paired with concrete relational tables',
      'SQL queries and step-by-step query execution walkthroughs',
      'Database design, functional dependencies, and normalisation (1NF–BCNF)',
      'Transactions, ACID properties, serialisability, and concurrency control',
    ],
    flashcardSuitability:
      'Useful for SQL clauses, normal form criteria, and ACID/isolation definitions.',
    tutorPersonaInstructions:
      'Use small tables when useful. Trace rows only if requested. Discuss locks or normalisation only when directly relevant.',
  },
  'theory-of-computation': {
    domain: 'theory-of-computation',
    label: 'Theory of Computation',
    teachingEmphasis: [
      'Formal tuple definitions (DFA, NFA, CFG, PDA, Turing Machine)',
      'State transition tables and ASCII/text automata diagrams',
      'Step-by-step machine construction and string acceptance traces',
      'Regular languages, pumping lemma, decidability, and reductions',
    ],
    flashcardSuitability:
      'Useful for formal tuple definitions and closure properties; machine construction requires practice.',
    tutorPersonaInstructions:
      'Always include formal definitions, transition tables or state diagrams, and trace example strings state-by-state.',
  },
  algorithms: {
    domain: 'algorithms',
    label: 'Algorithms Design and Analysis',
    teachingEmphasis: [
      'Algorithm intuition before formalising',
      'Step-by-step execution traces on small inputs',
      'Clean pseudocode and loop-invariant / correctness proofs',
      'Time and space complexity analysis and comparison of approaches (do not jump straight to optimal without explaining why)',
    ],
    flashcardSuitability:
      'Useful for recurrence relations and complexity classes; algorithm design requires reasoning practice.',
    tutorPersonaInstructions:
      'Build from brute-force/naive intuition to optimal design. Review student pseudocode/code for correctness and time/space complexity without handing out complete assignment solutions.',
  },
  'mathematics-iv': {
    domain: 'mathematics-iv',
    label: 'Mathematics IV (ODE/PDE)',
    teachingEmphasis: [
      'Why a particular solution method is selected for the given equation',
      'Step-by-step derivations and worked calculations',
      'Initial and boundary conditions and their physical/mathematical meaning',
      'Connections between different methods (e.g. separation of variables, Laplace/Fourier, characteristic equations)',
    ],
    flashcardSuitability:
      'Secondary; focus on worked derivations and method selection rather than rote flashcards.',
    tutorPersonaInstructions:
      'Always justify method selection first, show every intermediate algebraic/calculus step, and interpret boundary/initial conditions clearly.',
  },
  general: {
    domain: 'general',
    label: 'University Course',
    teachingEmphasis: [
      'Clear definitions and core principles from the lecture notes',
      'Step-by-step reasoning without skipping intermediate steps',
      'Worked examples and connections between concepts',
    ],
    flashcardSuitability:
      'Generate flashcards only for key terminology or definitions where recall helps.',
    tutorPersonaInstructions:
      'Teach like a careful university professor: rigorous, clear, step-by-step, prioritising uploaded lecture notes.',
  },
}

export function getSubjectProfile(domain: SubjectDomain): SubjectProfile {
  return subjectProfiles[domain] ?? subjectProfiles.general
}
