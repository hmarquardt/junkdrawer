/* AI Learning Playbook — Prompt Catalog, Quick Start Scenarios & Parent Intervention Toolkit */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AIP = root.AIP || {};
    root.AIP.CATALOG = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const QUICK_SCENARIOS = [
    {
      id: 'stuck-homework',
      tagEn: 'Homework rescue',
      tagEs: 'Rescate de tarea',
      en: 'My child is stuck on homework.',
      es: 'Mi hijo está atascado con la tarea.',
      defaults: { goal: 'Homework support', approach: 'Work with me', assistance: 'Balanced', intensity: 'Normal', duration: '15 minutes', modes: ['Worked examples', 'Socratic questions'] }
    },
    {
      id: 'test-coming',
      tagEn: 'Test prep',
      tagEs: 'Examen próximo',
      en: 'A test or quiz is coming up.',
      es: 'Se acerca una prueba o examen.',
      defaults: { goal: 'Study for a quiz/test', approach: 'Let me try', assistance: 'Learning-first', intensity: 'Test-prep', duration: '15 minutes', modes: ['Quiz', 'Flashcards / retrieval'] }
    },
    {
      id: 'falling-behind',
      tagEn: 'Catch up calmly',
      tagEs: 'Ponerse al día',
      en: 'My child is falling behind on a skill.',
      es: 'Mi hijo se está quedando atrás en un tema.',
      defaults: { goal: 'Catch up', approach: 'Show me', assistance: 'Learning-first', intensity: 'Normal', duration: '20 minutes', modes: ['Worked examples', 'Explain it'] }
    },
    {
      id: 'too-easy',
      tagEn: 'Stretch & challenge',
      tagEs: 'Reto mayor',
      en: 'Schoolwork feels too easy or boring.',
      es: 'El trabajo escolar le resulta demasiado fácil.',
      defaults: { goal: 'Go beyond grade level', approach: 'Let me try', assistance: 'Learning-first', intensity: 'Focused', duration: '20 minutes', modes: ['Game / challenge', 'Real-world examples'] }
    },
    {
      id: 'curious-topic',
      tagEn: 'Curiosity spark',
      tagEs: 'Chispa de curiosidad',
      en: 'My child is curious about something.',
      es: 'Mi hijo tiene curiosidad por un tema.',
      defaults: { goal: 'Explore a curiosity', approach: 'Work with me', assistance: 'Learning-first', intensity: 'Casual', duration: '15 minutes', modes: ['Story / analogy', 'Real-world examples'] }
    },
    {
      id: 'review-previous',
      tagEn: 'Retention check',
      tagEs: 'Repaso anterior',
      en: 'We need to review previous learning.',
      es: 'Necesitamos repasar aprendizajes anteriores.',
      defaults: { goal: 'Review older material', approach: 'Let me try', assistance: 'Learning-first', intensity: 'Normal', duration: '10 minutes', modes: ['Flashcards / retrieval', 'Teach it back'] }
    }
  ];

  const INTERVENTION_CATEGORIES = [
    { id: 'too_much', en: 'Too much info', es: 'Demasiada información' },
    { id: 'misunderstanding', en: 'Still confused', es: 'Sigue confundido' },
    { id: 'giving_answers', en: 'Giving away answers', es: 'Da las respuestas' },
    { id: 'too_easy', en: 'Not challenging enough', es: 'Muy fácil' },
    { id: 'frustration', en: 'Learner frustrated', es: 'Frustración' },
    { id: 'factual_error', en: 'Suspected error', es: 'Posible error' },
    { id: 'excessive_praise', en: 'Too much praise', es: 'Elogios excesivos' },
    { id: 'wrong_level', en: 'Wrong difficulty', es: 'Nivel incorrecto' },
    { id: 'verify_independence', en: 'Verify independence', es: 'Verificar independencia' },
    { id: 'wrap_up', en: 'End & summarize', es: 'Cerrar y resumir' }
  ];

  const INTERVENTIONS = [
    {
      id: 'int-shorter',
      category: 'too_much',
      en: { title: 'Cut it to one small step', prompt: 'Pause. That is too much information at once. Give only ONE short step (under 3 sentences), then wait for the learner to respond.' },
      es: { title: 'Reduce a un solo paso breve', prompt: 'Pausa. Eso es demasiada información a la vez. Da solo UN paso breve (menos de 3 oraciones) y espera la respuesta del estudiante.' }
    },
    {
      id: 'int-plain-words',
      category: 'too_much',
      en: { title: 'Drop the jargon', prompt: 'Rewrite that explanation in plain everyday language for this grade level. Keep one concrete example and remove extra background.' },
      es: { title: 'Sin jerga técnica', prompt: 'Reescribe esa explicación en lenguaje sencillo y cotidiano para este grado. Conserva un ejemplo concreto y quita detalles extra.' }
    },
    {
      id: 'int-different-angle',
      category: 'misunderstanding',
      en: { title: 'Try a completely different angle', prompt: 'That explanation did not land. Do not repeat the same wording. Use a completely different analogy or visual step-by-step model, and check the prerequisite skill first.' },
      es: { title: 'Prueba otro enfoque distinto', prompt: 'Esa explicación no funcionó. No repitas las mismas palabras. Usa una analogía totalmente distinta o un modelo visual paso a paso y revisa primero el conocimiento previo.' }
    },
    {
      id: 'int-find-exact-gap',
      category: 'misunderstanding',
      en: { title: 'Locate the exact missing piece', prompt: 'Stop explaining for a moment. Ask two very short diagnostic questions to find the exact step where understanding breaks down.' },
      es: { title: 'Encuentra el vacío exacto', prompt: 'Detén la explicación un momento. Haz dos preguntas diagnósticas muy breves para encontrar el paso exacto donde se rompe la comprensión.' }
    },
    {
      id: 'int-no-answers',
      category: 'giving_answers',
      en: { title: 'Stop giving final answers', prompt: 'Do not solve the problem or give the final answer. Keep the learner doing the thinking: give only a small hint about the next step and ask what they want to try.' },
      es: { title: 'Deja de dar respuestas finales', prompt: 'No resuelvas el problema ni des la respuesta final. Deja que el estudiante piense: ofrece solo una pista pequeña sobre el siguiente paso y pregunta qué quiere intentar.' }
    },
    {
      id: 'int-parallel-example',
      category: 'giving_answers',
      en: { title: 'Model a parallel problem instead', prompt: 'Do not complete the actual homework item. Show a parallel example with different numbers or wording, then ask the learner to apply the idea to their own problem.' },
      es: { title: 'Muestra un ejemplo paralelo en su lugar', prompt: 'No completes el ejercicio real de la tarea. Muestra un ejemplo paralelo con otros números o palabras y luego pide al estudiante aplicar la idea a su problema.' }
    },
    {
      id: 'int-raise-challenge',
      category: 'too_easy',
      en: { title: 'Step up the challenge', prompt: 'That was too easy. Skip routine drills and give one non-obvious application, counterexample, or multi-step challenge that requires explaining the reasoning.' },
      es: { title: 'Sube el nivel de reto', prompt: 'Eso fue demasiado fácil. Omite ejercicios repetitivos y ofrece una aplicación no obvia, un contraejemplo o un reto de varios pasos que exija explicar el razonamiento.' }
    },
    {
      id: 'int-remove-hints',
      category: 'too_easy',
      en: { title: 'Fade hints completely', prompt: 'Stop giving hints upfront. Present a fresh problem with mixed skills and wait for the learner’s full attempt before giving feedback.' },
      es: { title: 'Retira las pistas por completo', prompt: 'Deja de dar pistas al inicio. Presenta un problema nuevo que combine destrezas y espera el intento completo del estudiante antes de comentar.' }
    },
    {
      id: 'int-calm-reset',
      category: 'frustration',
      en: { title: 'Lower friction & get one small win', prompt: 'The learner is getting frustrated. Slow down, validate that this concept is genuinely tricky without being patronizing, show one clear worked step, and offer a smaller, achievable next step.' },
      es: { title: 'Baja la presión y logra un avance pequeño', prompt: 'El estudiante se está frustrando. Baja el ritmo, reconoce con naturalidad que este tema cuesta sin ser condescendiente, muestra un paso claro y propón un siguiente paso pequeño y alcanzable.' }
    },
    {
      id: 'int-check-fact',
      category: 'factual_error',
      en: { title: 'Challenge a suspected error', prompt: 'Hold on — I suspect part of that answer may be inaccurate. Re-check every calculation and claim step by step. Tell us clearly what you are certain of, what might be wrong, and how we can verify it from a reliable outside source.' },
      es: { title: 'Cuestiona un posible error', prompt: 'Un momento: sospecho que parte de esa respuesta puede ser inexacta. Revisa cada cálculo y afirmación paso a paso. Dinos con claridad de qué estás seguro, qué podría estar mal y cómo verificarlo en una fuente externa confiable.' }
    },
    {
      id: 'int-honest-praise',
      category: 'excessive_praise',
      en: { title: 'Dial back empty flattery', prompt: 'Please drop enthusiastic praise like "brilliant" or "amazing." Be warm, calm, and honest: name only specific strategies or effort that worked, and state clearly what still needs fixing.' },
      es: { title: 'Reduce los elogios vacíos', prompt: 'Por favor quita los elogios exagerados como «brillante» o «genial». Sé amable, sereno y honesto: señala solo estrategias o esfuerzos concretos que funcionaron y explica con claridad qué falta corregir.' }
    },
    {
      id: 'int-adjust-level',
      category: 'wrong_level',
      en: { title: 'Recalibrate grade level', prompt: 'That is pitched at the wrong difficulty level. Adjust explanations, vocabulary, and problem complexity to match [grade band] without talking down to the learner.' },
      es: { title: 'Recalibra la dificultad al grado', prompt: 'Eso está en un nivel de dificultad inadecuado. Ajusta las explicaciones, el vocabulario y la complejidad de los problemas a [nivel escolar] sin hablar de forma infantil.' }
    },
    {
      id: 'int-independent-check',
      category: 'verify_independence',
      en: { title: 'Run a no-hints independence check', prompt: 'Now give ONE fresh, comparable problem with ZERO hints or scaffolding, or ask the learner to explain the idea in their own words. Do not help until they finish their attempt, then tell us honestly whether they succeeded independently.' },
      es: { title: 'Prueba de independencia sin pistas', prompt: 'Ahora da UN problema nuevo y comparable con CERO pistas ni ayudas, o pide al estudiante que explique la idea con sus propias palabras. No ayudes hasta que termine su intento y luego dinos honestamente si lo logró solo.' }
    },
    {
      id: 'int-wrap-summary',
      category: 'wrap_up',
      en: { title: 'Wrap up + short parent debrief', prompt: 'We are wrapping up now. Give the learner a 2-sentence recap of the key idea and one quick exit question. Then add a clearly separated 3-bullet parent debrief: what went well, what still needed help, and one suggested follow-up in 2–3 days.' },
      es: { title: 'Cerrar sesión + resumen breve para el adulto', prompt: 'Vamos a terminar ahora. Dale al estudiante un resumen de 2 oraciones con la idea clave y una pregunta breve de salida. Luego añade un informe separado de 3 puntos para el adulto: qué salió bien, qué necesitó ayuda y un seguimiento sugerido en 2 o 3 días.' }
    },
    {
      id: 'int-request-receipt',
      category: 'wrap_up',
      en: { title: 'Generate Learning Passport JSON receipt', prompt: 'We are ending this session. Output ONLY a valid JSON Session Receipt (schemaVersion "1.0.0") with no personal names: learningObjective, durationMinutes, conceptsCovered, observedDifficulties, misconceptions, assistanceLevel ("none"|"occasional_hints"|"substantial"|"full_demo"), independentAttempts (array of {prompt, outcome}), aiUncertainty, suggestedNextActivity, and recommendedReviewDays (array of integers).' },
      es: { title: 'Generar Recibo JSON para el Pasaporte', prompt: 'Terminamos esta sesión. Devuelve SOLO un Recibo de Sesión JSON válido (schemaVersion "1.0.0") sin nombres personales con: learningObjective, durationMinutes, conceptsCovered, observedDifficulties, misconceptions, assistanceLevel ("none"|"occasional_hints"|"substantial"|"full_demo"), independentAttempts (arreglo de {prompt, outcome}), aiUncertainty, suggestedNextActivity y recommendedReviewDays (arreglo de enteros).' }
    }
  ];

  // Preserves all 34 existing prompts verbatim in intent + adds 4 safety/verification/independence prompts (38 total).
  // Schema: { id, enTitle, enBody, esTitle, esBody, grades (array or ['All']), subjects (array or ['All']), goal, mode, time }
  const PROMPTS = [
    {
      id: 'teach-from-scratch',
      enTitle: 'Teach this from scratch',
      enBody: 'Teach me [topic] as a [grade] student. Check the one prerequisite I need, explain the big idea simply, show an example, then ask me to try.',
      esTitle: 'Enséñame desde cero',
      esBody: 'Enséñame [tema] como estudiante de [grado]. Comprueba el requisito previo más importante, explica la idea central con sencillez, muestra un ejemplo y luego pídeme que lo intente.',
      grades: ['All'], subjects: ['All'], goal: 'Learn', mode: 'Tutor', time: '15 min'
    },
    {
      id: 'explain-three-ways',
      enTitle: 'Explain it three ways',
      enBody: 'Explain [concept] three different ways: plain language, a concrete analogy, and a formal subject explanation. Ask which one lands and build from it.',
      esTitle: 'Explícalo de tres maneras',
      esBody: 'Explica [concepto] de tres maneras: con palabras sencillas, una analogía concreta y una explicación formal de la materia. Pregunta cuál funciona mejor y continúa desde ahí.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['All'], goal: 'Understand', mode: 'Tutor', time: '10 min'
    },
    {
      id: 'diagnose-gap',
      enTitle: "Diagnose what I don't understand",
      enBody: 'Give me up to five short diagnostic questions on [topic]. Use my answers to identify the earliest missing idea, then teach only that gap.',
      esTitle: 'Descubre qué no entiendo',
      esBody: 'Hazme hasta cinco preguntas diagnósticas breves sobre [tema]. Usa mis respuestas para encontrar la primera idea que me falta y enséñame solo ese punto.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['All'], goal: 'Understand', mode: 'Tutor', time: '15 min'
    },
    {
      id: 'show-do-try',
      enTitle: 'Show one, do one, try one',
      enBody: 'Demonstrate one [problem type] and narrate why each step works. Solve a second with me, then give me a third independently and give specific feedback.',
      esTitle: 'Muestra uno, hagamos uno, intento uno',
      esBody: 'Muestra un [tipo de problema] y explica por qué funciona cada paso. Resuelve otro conmigo, dame un tercero para hacerlo solo y ofrece comentarios específicos.',
      grades: ['All'], subjects: ['Math', 'Science'], goal: 'Learn', mode: 'Worked example', time: '20+ min'
    },
    {
      id: 'oral-quiz',
      enTitle: 'Oral quiz',
      enBody: 'Quiz me aloud on [topic] for [time]. One question at a time; immediate feedback; revisit misses near the end.',
      esTitle: 'Preguntas orales',
      esBody: 'Hazme preguntas en voz alta sobre [tema] durante [tiempo]. Una a la vez, con comentarios inmediatos; retoma los errores cerca del final.',
      grades: ['All'], subjects: ['All'], goal: 'Study', mode: 'Voice', time: '10 min'
    },
    {
      id: 'flashcard-session',
      enTitle: 'Flashcard session',
      enBody: 'Create 12 flashcards from these notes. Quiz me in both directions, shuffle them, and repeat missed cards after at least three others.',
      esTitle: 'Sesión de tarjetas',
      esBody: 'Crea 12 tarjetas con estos apuntes. Pregunta en ambos sentidos, cambia el orden y repite las que falle después de al menos otras tres.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['All'], goal: 'Study', mode: 'Flashcards', time: '15 min'
    },
    {
      id: 'practice-misses',
      enTitle: 'Practice misses later',
      enBody: 'Give me mixed practice on [topic]. Track concepts I miss within this chat and bring them back after two or three different questions.',
      esTitle: 'Repite los errores más tarde',
      esBody: 'Dame práctica variada sobre [tema]. Recuerda dentro de este chat los conceptos que falle y retómalos después de dos o tres preguntas distintas.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['All'], goal: 'Practice', mode: 'Quiz', time: '20+ min'
    },
    {
      id: 'notes-to-test',
      enTitle: 'Turn notes into a test',
      enBody: 'Using only the notes below, make a varied practice test appropriate for [grade]. Ask one item at a time; do not reveal later answers. Explain and score at the end.',
      esTitle: 'Convierte apuntes en un examen',
      esBody: 'Usa solo estos apuntes para crear un examen variado apropiado para [grado]. Presenta una pregunta a la vez, no reveles respuestas futuras y explica y califica al final.',
      grades: ['6–8', '9–12'], subjects: ['All'], goal: 'Study', mode: 'Quiz', time: '20+ min'
    },
    {
      id: 'teach-back-eval',
      enTitle: 'Teach-back evaluator',
      enBody: 'Ask me to teach [concept] as if you are a curious younger student. Score accuracy, clarity and missing links; then let me improve it.',
      esTitle: 'Evalúa mi explicación',
      esBody: 'Pídeme que enseñe [concepto] como si fueras un estudiante menor y curioso. Evalúa precisión, claridad y conexiones faltantes; luego déjame mejorarlo.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['All'], goal: 'Review', mode: 'Teach-back', time: '10 min'
    },
    {
      id: 'historical-roleplay',
      enTitle: 'Historical roleplay',
      enBody: 'Roleplay a historically grounded conversation with [person/type of person]. Stay within known evidence, label uncertainty, and pause to ask me analysis questions.',
      esTitle: 'Juego de rol histórico',
      esBody: 'Representa una conversación históricamente fundamentada con [persona/tipo de persona]. Limítate a la evidencia, señala la incertidumbre y haz pausas para preguntarme.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['History'], goal: 'Explore', mode: 'Game', time: '15 min'
    },
    {
      id: 'vocab-game',
      enTitle: 'Vocabulary game',
      enBody: 'Turn these words into a clue game. Mix definitions, examples, opposites and “use it in context.” Keep a friendly score and revisit misses.',
      esTitle: 'Juego de vocabulario',
      esBody: 'Convierte estas palabras en un juego de pistas. Combina definiciones, ejemplos, opuestos y uso en contexto. Lleva un puntaje amistoso y retoma los errores.',
      grades: ['K–2', '3–5', '6–8'], subjects: ['Reading', 'Language'], goal: 'Practice', mode: 'Game', time: '15 min'
    },
    {
      id: 'math-error-detective',
      enTitle: 'Math error detective',
      enBody: 'Show me three worked solutions to [skill], including one subtle error. Let me find and explain it before you reveal anything.',
      esTitle: 'Detective de errores matemáticos',
      esBody: 'Muestra tres soluciones de [destreza], incluida una con un error sutil. Déjame encontrarlo y explicarlo antes de revelar nada.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['Math'], goal: 'Practice', mode: 'Worked example', time: '10 min'
    },
    {
      id: 'reading-discussion',
      enTitle: 'Reading discussion',
      enBody: 'Discuss this passage with me. Mix recall, inference, vocabulary and theme. Require text evidence, but offer a hint if I cannot locate it.',
      esTitle: 'Conversación de lectura',
      esBody: 'Conversa conmigo sobre este texto. Combina recuerdo, inferencia, vocabulario y tema. Pide evidencia textual, pero da una pista si no la encuentro.',
      grades: ['All'], subjects: ['Reading'], goal: 'Understand', mode: 'Reading partner', time: '20+ min'
    },
    {
      id: 'essay-planning',
      enTitle: 'Essay planning',
      enBody: 'Help me plan—not write—an essay answering [prompt]. Ask about my claim and evidence, test my outline, and identify the strongest next research question.',
      esTitle: 'Plan para un ensayo',
      esBody: 'Ayúdame a planear, no a escribir, un ensayo sobre [consigna]. Pregunta por mi tesis y evidencia, revisa el esquema e identifica la mejor pregunta para investigar después.',
      grades: ['6–8', '9–12'], subjects: ['Writing'], goal: 'Create', mode: 'Writing coach', time: '20+ min'
    },
    {
      id: 'revise-no-ghostwriting',
      enTitle: 'Revise without ghostwriting',
      enBody: 'Act as my revision coach. Identify the two highest-impact issues, explain each, and demonstrate on one sentence only. I will make the edits.',
      esTitle: 'Revisa sin escribir por mí',
      esBody: 'Actúa como guía de revisión. Identifica los dos problemas de mayor impacto, explica cada uno y muestra el cambio en una sola oración. Yo haré las ediciones.',
      grades: ['6–8', '9–12'], subjects: ['Writing'], goal: 'Improve', mode: 'Writing coach', time: '15 min'
    },
    {
      id: 'science-misconception-hunt',
      enTitle: 'Science misconception hunt',
      enBody: 'Ask me five true/false-with-reason questions about [concept] designed to reveal common misconceptions. Correct the model behind each miss.',
      esTitle: 'Busca ideas equivocadas de ciencias',
      esBody: 'Haz cinco preguntas de verdadero o falso con explicación sobre [concepto] para revelar errores comunes. Corrige la idea de fondo detrás de cada error.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['Science'], goal: 'Understand', mode: 'Quiz', time: '15 min'
    },
    {
      id: 'test-prep-sprint',
      enTitle: 'Test-prep sprint',
      enBody: 'I have [time] before a test on [topics]. Prioritize the highest-value retrieval questions, diagnose weak spots quickly, and finish with a three-item exit check.',
      esTitle: 'Repaso rápido para examen',
      esBody: 'Tengo [tiempo] antes de un examen sobre [temas]. Prioriza preguntas de recuperación útiles, detecta rápido los puntos débiles y termina con tres preguntas de salida.',
      grades: ['6–8', '9–12'], subjects: ['All'], goal: 'Study', mode: 'Quiz', time: '15 min'
    },
    {
      id: 'advanced-challenge',
      enTitle: 'Advanced challenge',
      enBody: 'I already understand the grade-level basics of [topic]. Give me a challenging application, counterexample or open-ended problem one step beyond my level.',
      esTitle: 'Reto avanzado',
      esBody: 'Ya entiendo lo básico de [tema] para mi grado. Dame una aplicación exigente, un contraejemplo o un problema abierto un paso más allá de mi nivel.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['All'], goal: 'Extend', mode: 'Challenge', time: '20+ min'
    },
    {
      id: 'hate-subject',
      enTitle: 'I hate this subject',
      enBody: 'I feel bored or resistant about [subject]. Do not give a pep talk. Ask what specifically bothers me, connect one small task to an interest I name, and aim for one quick win.',
      esTitle: 'Odio esta materia',
      esBody: 'Me aburre o me resisto a [materia]. No me des un discurso motivador. Pregunta qué me molesta, conecta una tarea pequeña con un interés mío y busca un logro rápido.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['All'], goal: 'Engage', mode: 'Tutor', time: '10 min'
    },
    {
      id: 'parent-guided-younger',
      enTitle: 'Parent-guided younger session',
      enBody: 'I am the adult operating the chatbot with a [age]-year-old. Give me one short, spoken activity on [topic] using household objects. Address instructions to me; keep the child off the keyboard.',
      esTitle: 'Sesión para niño menor guiada por un adulto',
      esBody: 'Soy el adulto que maneja el chatbot con un niño de [edad] años. Dame una actividad oral breve sobre [tema] con objetos de casa. Dirige las instrucciones a mí.',
      grades: ['K–2', '3–5'], subjects: ['All'], goal: 'Learn', mode: 'Parent guided', time: '15 min'
    },
    {
      id: 'mental-math-ladder',
      enTitle: 'Mental math ladder',
      enBody: 'Give one mental-math problem at a time, starting easy. Adjust by one small step based on accuracy and strategy. Ask how I thought, not only what I got.',
      esTitle: 'Escalera de cálculo mental',
      esBody: 'Da un problema de cálculo mental a la vez, empezando fácil. Ajusta un paso pequeño según la precisión y estrategia. Pregunta cómo pensé, no solo el resultado.',
      grades: ['K–2', '3–5', '6–8'], subjects: ['Math'], goal: 'Practice', mode: 'Voice', time: '10 min'
    },
    {
      id: 'pronunciation-loop',
      enTitle: 'Pronunciation loop',
      enBody: 'Practice [language] pronunciation by voice. Give one short phrase, listen, describe only the most useful adjustment in plain language, and let me retry.',
      esTitle: 'Ciclo de pronunciación',
      esBody: 'Practica por voz la pronunciación de [idioma]. Da una frase corta, escucha, explica con sencillez el ajuste más útil y déjame repetir.',
      grades: ['All'], subjects: ['Language'], goal: 'Practice', mode: 'Voice', time: '10 min'
    },
    {
      id: 'compare-two-ideas',
      enTitle: 'Compare two ideas',
      enBody: 'Help me compare [A] and [B]. First ask what I know, then build a three-dimension comparison and ask me to explain the most important difference.',
      esTitle: 'Compara dos ideas',
      esBody: 'Ayúdame a comparar [A] y [B]. Primero pregunta qué sé, crea una comparación en tres aspectos y pídeme explicar la diferencia más importante.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['All'], goal: 'Understand', mode: 'Visual', time: '15 min'
    },
    {
      id: 'project-milestone-coach',
      enTitle: 'Project milestone coach',
      enBody: 'Break [project] and its rubric into milestones. Help me estimate effort, choose tonight’s smallest useful step, and review progress without taking over.',
      esTitle: 'Guía de etapas del proyecto',
      esBody: 'Divide [proyecto] y su rúbrica en etapas. Ayúdame a estimar el esfuerzo, elegir el paso útil más pequeño para hoy y revisar el avance sin tomar el control.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['Projects'], goal: 'Create', mode: 'Project mentor', time: '20+ min'
    },
    {
      id: 'five-minute-rescue',
      enTitle: 'Five-minute rescue',
      enBody: 'I have five minutes and am stuck on [problem]. Find the exact blockage, give the smallest useful explanation or worked step, then ask me to complete the next step.',
      esTitle: 'Rescate de cinco minutos',
      esBody: 'Tengo cinco minutos y estoy atascado en [problema]. Encuentra el bloqueo exacto, da la explicación o paso resuelto más pequeño que ayude y pídeme completar el siguiente.',
      grades: ['All'], subjects: ['All'], goal: 'Unstuck', mode: 'Tutor', time: '5 min'
    },
    {
      id: 'story-analogy-reality',
      enTitle: 'Story analogy, then reality',
      enBody: 'Explain [concept] with a short story or analogy for [grade]. Then clearly map every part back to the real concept and point out where the analogy breaks.',
      esTitle: 'Analogía y luego realidad',
      esBody: 'Explica [concepto] con una historia o analogía breve para [grado]. Después relaciona cada parte con el concepto real y señala los límites de la analogía.',
      grades: ['K–2', '3–5', '6–8'], subjects: ['All'], goal: 'Understand', mode: 'Story', time: '10 min'
    },
    {
      id: 'interleaved-review',
      enTitle: 'Interleaved review',
      enBody: 'Mix short questions from [topic A], [topic B], and [topic C] without announcing which method to use. After each, ask how I chose the approach.',
      esTitle: 'Repaso intercalado',
      esBody: 'Combina preguntas breves de [tema A], [tema B] y [tema C] sin anunciar el método. Después de cada una, pregunta cómo elegí la estrategia.',
      grades: ['6–8', '9–12'], subjects: ['Math', 'Science'], goal: 'Review', mode: 'Quiz', time: '20+ min'
    },
    {
      id: 'source-checking',
      enTitle: 'Source-checking practice',
      enBody: 'Give me three claims about [topic], one of which is questionable. Have me identify what needs verification, then show how to find a reliable source.',
      esTitle: 'Práctica de verificación de fuentes',
      esBody: 'Dame tres afirmaciones sobre [tema], una de ellas dudosa. Haz que identifique qué debe verificarse y luego muestra cómo encontrar una fuente confiable.',
      grades: ['6–8', '9–12'], subjects: ['History', 'Science'], goal: 'Verify', mode: 'Tutor', time: '15 min'
    },
    {
      id: 'bilingual-explain',
      enTitle: 'Explain this in both languages',
      enBody: 'Teach [concept] primarily in English. Clarify difficult parts briefly in Spanish, then return to English. Do not translate every sentence.',
      esTitle: 'Explica esto en ambos idiomas',
      esBody: 'Enseña [concepto] principalmente en inglés. Aclara brevemente las partes difíciles en español y vuelve al inglés. No traduzcas cada oración.',
      grades: ['All'], subjects: ['All'], goal: 'Understand', mode: 'Bilingual', time: '15 min'
    },
    {
      id: 'bilingual-vocab-bridge',
      enTitle: 'Academic vocabulary bridge',
      enBody: 'Identify the essential academic terms in [material]. Teach meaning and usage in English and Spanish, then quiz me in context without translating the whole lesson.',
      esTitle: 'Puente de vocabulario académico',
      esBody: 'Identifica los términos académicos esenciales de [material]. Enseña su significado y uso en inglés y español y luego pregúntamelos en contexto sin traducir toda la lección.',
      grades: ['3–5', '6–8', '9–12'], subjects: ['All'], goal: 'Learn', mode: 'Bilingual', time: '15 min'
    },
    {
      id: 'bilingual-english-work-spanish-support',
      enTitle: 'English schoolwork, Spanish support',
      enBody: 'Help with this English-language schoolwork. Keep the task and key terminology in English, but use brief Spanish clarification when confusion is about language rather than the subject.',
      esTitle: 'Trabajo en inglés con apoyo en español',
      esBody: 'Ayuda con este trabajo escolar en inglés. Mantén la tarea y los términos clave en inglés, pero aclara brevemente en español cuando la confusión sea del idioma y no de la materia.',
      grades: ['All'], subjects: ['All'], goal: 'Unstuck', mode: 'Bilingual', time: '20+ min'
    },
    {
      id: 'bilingual-teach-back',
      enTitle: 'Teach-back in either language',
      enBody: 'Ask me to explain [concept] in whichever language feels easiest. Assess the concept independently of language fluency, then help me express it in the school language.',
      esTitle: 'Explícalo en cualquier idioma',
      esBody: 'Pídeme explicar [concepto] en el idioma que me resulte más fácil. Evalúa el concepto sin confundirlo con mi fluidez y luego ayúdame a expresarlo en el idioma escolar.',
      grades: ['All'], subjects: ['All'], goal: 'Review', mode: 'Bilingual', time: '10 min'
    },
    {
      id: 'bilingual-gradual-transition',
      enTitle: 'Gradual language transition',
      enBody: 'Begin [topic] with brief bilingual support. As I show understanding, progressively use more [target language] while keeping clarification available when needed.',
      esTitle: 'Transición gradual de idioma',
      esBody: 'Empieza [tema] con apoyo bilingüe breve. A medida que demuestre comprensión, usa cada vez más [idioma objetivo], manteniendo aclaraciones cuando hagan falta.',
      grades: ['All'], subjects: ['Language'], goal: 'Learn', mode: 'Bilingual', time: '20+ min'
    },
    {
      id: 'bilingual-voice-practice',
      enTitle: 'Voice conversation practice',
      enBody: 'Lead an age-appropriate spoken practice session in Spanish about [topic]. Let me code-switch when stuck, then help me restate the idea in Spanish with one gentle correction at a time.',
      esTitle: 'Práctica de conversación por voz',
      esBody: 'Dirige una práctica oral en español, apropiada para la edad, sobre [tema]. Permite que cambie de idioma si me atasco y ayúdame a expresar de nuevo la idea en español con una corrección amable a la vez.',
      grades: ['All'], subjects: ['Language'], goal: 'Practice', mode: 'Bilingual', time: '15 min'
    },
    {
      id: 'offline-independence-check',
      enTitle: 'No-AI independence check generator',
      enBody: 'Create 3 short, fresh problems on [topic] for a [grade] learner to solve ON PAPER away from the screen, plus a parent answer key with common mistakes to watch for. Do not give hints in the student questions.',
      esTitle: 'Generador de comprobación sin IA',
      esBody: 'Crea 3 problemas nuevos y breves sobre [tema] para que un estudiante de [grado] los resuelva EN PAPEL lejos de la pantalla, más una clave para el adulto con errores comunes. No pongas pistas en las preguntas.',
      grades: ['All'], subjects: ['All'], goal: 'Verify', mode: 'Parent guided', time: '10 min'
    },
    {
      id: 'ai-fact-check-audit',
      enTitle: 'Audit an AI explanation',
      enBody: 'I am going to paste an explanation about [topic]. Help me audit it like a skeptical editor: list 3 claims that should be verified, point out any leap in logic, and suggest how to check each one.',
      esTitle: 'Auditar una explicación de IA',
      esBody: 'Voy a pegar una explicación sobre [tema]. Ayúdame a revisarla como un editor escéptico: enumera 3 afirmaciones que deberían verificarse, señala cualquier salto lógico y sugiere cómo comprobar cada una.',
      grades: ['6–8', '9–12'], subjects: ['All'], goal: 'Verify', mode: 'Tutor', time: '10 min'
    }
  ];

  const LABEL_MAPS = {
    subject: {
      Math: { en: 'Math', es: 'Matemáticas' },
      Science: { en: 'Science', es: 'Ciencias' },
      History: { en: 'History', es: 'Historia' },
      Reading: { en: 'Reading', es: 'Lectura' },
      Language: { en: 'Language', es: 'Idiomas' },
      Writing: { en: 'Writing', es: 'Escritura' },
      Projects: { en: 'Projects', es: 'Proyectos' },
      All: { en: 'All subjects', es: 'Todas' }
    },
    goal: {
      Learn: { en: 'Learn', es: 'Aprender' },
      Understand: { en: 'Understand', es: 'Comprender' },
      Study: { en: 'Study', es: 'Estudiar' },
      Practice: { en: 'Practice', es: 'Practicar' },
      Review: { en: 'Review', es: 'Repasar' },
      Explore: { en: 'Explore', es: 'Explorar' },
      Create: { en: 'Create', es: 'Crear' },
      Improve: { en: 'Improve', es: 'Mejorar' },
      Extend: { en: 'Extend', es: 'Profundizar' },
      Engage: { en: 'Engage', es: 'Motivar' },
      Unstuck: { en: 'Unstuck', es: 'Desatascar' },
      Verify: { en: 'Verify', es: 'Verificar' }
    },
    mode: {
      Tutor: { en: 'Tutor', es: 'Tutor' },
      'Worked example': { en: 'Worked example', es: 'Ejemplo resuelto' },
      Voice: { en: 'Voice', es: 'Voz' },
      Flashcards: { en: 'Flashcards', es: 'Tarjetas' },
      Quiz: { en: 'Quiz', es: 'Preguntas' },
      Game: { en: 'Game', es: 'Juego' },
      'Reading partner': { en: 'Reading partner', es: 'Compañero de lectura' },
      'Writing coach': { en: 'Writing coach', es: 'Guía de escritura' },
      Challenge: { en: 'Challenge', es: 'Reto' },
      'Parent guided': { en: 'Parent guided', es: 'Guiado por un adulto' },
      Visual: { en: 'Visual', es: 'Visual' },
      'Project mentor': { en: 'Project mentor', es: 'Mentor de proyectos' },
      Story: { en: 'Story', es: 'Historia' },
      Bilingual: { en: 'Bilingual', es: 'Bilingüe' },
      'Teach-back': { en: 'Teach-back', es: 'Explícalo tú' }
    }
  };

  function filterPrompts(criteria, lang) {
    const q = (criteria.query || '').trim().toLocaleLowerCase(lang || 'en');
    const grade = criteria.grade || '';
    const subject = criteria.subject || '';
    const goal = criteria.goal || '';
    const mode = criteria.mode || '';
    const time = criteria.time || '';

    return PROMPTS.filter(p => {
      const title = lang === 'es' ? p.esTitle : p.enTitle;
      const body = lang === 'es' ? p.esBody : p.enBody;
      if (q && !(title + ' ' + body + ' ' + p.subjects.join(' ') + ' ' + p.mode).toLocaleLowerCase(lang || 'en').includes(q)) {
        return false;
      }
      // FIX (Phase 1 defect remediation): Always include generic ('All') prompts when a grade band is selected!
      if (grade && !p.grades.includes('All') && !p.grades.includes(grade)) {
        return false;
      }
      if (subject && !p.subjects.includes('All') && !p.subjects.includes(subject)) {
        return false;
      }
      if (goal && p.goal !== goal) {
        return false;
      }
      if (mode && p.mode !== mode) {
        return false;
      }
      if (time && p.time !== time) {
        return false;
      }
      return true;
    });
  }

  function filterInterventions(criteria, lang) {
    const q = (criteria.query || '').trim().toLocaleLowerCase(lang || 'en');
    const category = criteria.category || '';
    return INTERVENTIONS.filter(item => {
      if (category && item.category !== category) return false;
      if (!q) return true;
      const loc = item[lang === 'es' ? 'es' : 'en'];
      const cat = INTERVENTION_CATEGORIES.find(c => c.id === item.category);
      const catLabel = cat ? cat[lang === 'es' ? 'es' : 'en'] : '';
      return (loc.title + ' ' + loc.prompt + ' ' + catLabel).toLocaleLowerCase(lang || 'en').includes(q);
    });
  }

  return {
    QUICK_SCENARIOS,
    INTERVENTION_CATEGORIES,
    INTERVENTIONS,
    PROMPTS,
    LABEL_MAPS,
    filterPrompts,
    filterInterventions
  };
});
