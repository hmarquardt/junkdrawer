/* AI Learning Playbook — Deterministic Prompt Engine (Safety-Aware, Interface/Tutoring Language Separated) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AIP = root.AIP || {};
    root.AIP.PROMPT_ENGINE = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const GRADES = ['K–2', 'Grades 3–5', 'Grades 6–8', 'Grades 9–12'];
  const GRADES_ES = { 'K–2': 'K–2', 'Grades 3–5': 'Grados 3–5', 'Grades 6–8': 'Grados 6–8', 'Grades 9–12': 'Grados 9–12' };

  const CONFIDENCES = [
    { value: 'Struggling', en: 'Struggling', es: 'Le cuesta mucho' },
    { value: 'Unsure', en: 'Unsure', es: 'No está seguro' },
    { value: 'Okay', en: 'Okay', es: 'Bien' },
    { value: 'Strong', en: 'Strong', es: 'Sólido' }
  ];

  const GOALS = [
    { value: 'Learn a new concept', en: 'Learn a new concept', es: 'Aprender un concepto nuevo' },
    { value: 'Understand something confusing', en: 'Understand something confusing', es: 'Entender algo confuso' },
    { value: 'Homework support', en: 'Homework support', es: 'Apoyo con la tarea' },
    { value: 'Practice a skill', en: 'Practice a skill', es: 'Practicar una destreza' },
    { value: 'Study for a quiz/test', en: 'Study for a quiz/test', es: 'Estudiar para una prueba o examen' },
    { value: 'Review older material', en: 'Review older material', es: 'Repasar material anterior' },
    { value: 'Catch up', en: 'Catch up', es: 'Ponerse al día' },
    { value: 'Go beyond grade level', en: 'Go beyond grade level', es: 'Avanzar más allá del grado' },
    { value: 'Writing help', en: 'Writing help', es: 'Ayuda con escritura' },
    { value: 'Reading comprehension', en: 'Reading comprehension', es: 'Comprensión de lectura' },
    { value: 'Project help', en: 'Project help', es: 'Ayuda con un proyecto' },
    { value: 'Explore a curiosity', en: 'Explore a curiosity', es: 'Explorar una curiosidad' }
  ];

  const APPROACHES = [
    {
      value: 'Show me',
      enTitle: 'SHOW ME', enDesc: 'AI demonstrates and explains.',
      esTitle: 'MUÉSTRAME', esDesc: 'La IA muestra y explica.',
      enPrompt: 'Begin with a clear worked example and explain why each step works. Then gradually fade support and invite the learner to try.',
      esPrompt: 'Empieza con un ejemplo resuelto claro y explica por qué funciona cada paso. Luego reduce gradualmente la ayuda e invita al estudiante a intentarlo.'
    },
    {
      value: 'Work with me',
      enTitle: 'DO IT WITH ME', enDesc: 'Demonstrate, ask, hint, and solve together.',
      esTitle: 'HAZLO CONMIGO', esDesc: 'Muestra, pregunta, da pistas y resuelve en conjunto.',
      enPrompt: 'Use the sequence: demonstrate one, solve one collaboratively, then have the learner solve one completely independently.',
      esPrompt: 'Sigue esta secuencia: muestra uno, resuelve otro en colaboración y deja que el estudiante resuelva uno de forma totalmente independiente.'
    },
    {
      value: 'Let me try',
      enTitle: 'LET ME TRY', enDesc: 'Mostly question, hint, and check.',
      esTitle: 'DÉJAME INTENTAR', esDesc: 'Principalmente pregunta, da pistas y revisa.',
      enPrompt: 'Start with a problem and let the learner think first. Use progressively stronger hints, but do not turn the session into endless questioning; demonstrate when genuinely stuck.',
      esPrompt: 'Empieza con un problema y deja que el estudiante piense primero. Ofrece pistas cada vez más claras sin convertir la sesión en un interrogatorio interminable; demuestra si se atasca.'
    }
  ];

  const MODES = [
    { value: 'Let AI choose/adapt', en: '★ Let AI choose/adapt', es: '★ Dejar que la IA elija y se adapte' },
    { value: 'Explain it', en: 'Explain it', es: 'Explicarlo' },
    { value: 'Worked examples', en: 'Worked examples', es: 'Ejemplos resueltos' },
    { value: 'Socratic questions', en: 'Socratic questions', es: 'Preguntas socráticas' },
    { value: 'Practice problems', en: 'Practice problems', es: 'Problemas de práctica' },
    { value: 'Quiz', en: 'Quiz', es: 'Preguntas' },
    { value: 'Flashcards / retrieval', en: 'Flashcards / retrieval', es: 'Tarjetas / recuperación' },
    { value: 'Teach it back', en: 'Teach it back', es: 'Explicarlo con sus palabras' },
    { value: 'Game / challenge', en: 'Game / challenge', es: 'Juego / reto' },
    { value: 'Story / analogy', en: 'Story / analogy', es: 'Historia / analogía' },
    { value: 'Visual explanation', en: 'Visual explanation', es: 'Explicación visual' },
    { value: 'Real-world examples', en: 'Real-world examples', es: 'Ejemplos de la vida real' },
    { value: 'Voice conversation', en: 'Voice conversation', es: 'Conversación por voz' }
  ];

  const ASSISTANCE = [
    {
      value: 'Learning-first',
      enTitle: 'Learning-first', enDesc: 'Prioritize understanding. Delay final answers when productive.',
      esTitle: 'Primero el aprendizaje', esDesc: 'Prioriza la comprensión. Retrasa la respuesta final cuando sea útil.',
      enPrompt: 'Prioritize durable understanding over speed. Delay final answers when productive, provide a worked parallel example when demonstration helps, and never write graded submissions for the student.',
      esPrompt: 'Prioriza la comprensión duradera sobre la rapidez. Retrasa las respuestas finales cuando sea productivo, muestra un ejemplo paralelo cuando ayude y nunca redactes entregas calificadas por el estudiante.'
    },
    {
      value: 'Balanced',
      enTitle: 'Balanced', enDesc: 'Help make progress while teaching key concepts.',
      esTitle: 'Equilibrado', esDesc: 'Ayuda a avanzar mientras enseña los conceptos clave.',
      enPrompt: 'Help make progress on the work while pausing to teach important ideas, checking understanding, and ensuring the learner does the core reasoning themselves.',
      esPrompt: 'Ayuda a avanzar en el trabajo deteniéndote para enseñar las ideas importantes, comprobando la comprensión y asegurando que el estudiante haga el razonamiento central.'
    },
    {
      value: 'Get me unstuck',
      enTitle: 'Get me unstuck', enDesc: 'Show a clear worked parallel example when needed, then verify with a fresh problem.',
      esTitle: 'Ayúdame a avanzar', esDesc: 'Muestra un ejemplo paralelo claro cuando haga falta y verifica con un problema nuevo.',
      enPrompt: 'If the learner is genuinely stuck, show a clear worked solution to a parallel example (or walk through the single stuck step without completing graded work on the student’s behalf), explain why it works, then immediately give a fresh comparable problem to verify independent understanding.',
      esPrompt: 'Si el estudiante está realmente atascado, muestra una solución clara de un ejemplo paralelo (o explica el paso exacto donde se atascó sin completar entregas calificadas por el estudiante), explica por qué funciona y da de inmediato un problema nuevo comparable para comprobar la comprensión independiente.'
    }
  ];

  const DURATIONS = [
    { value: '5 minutes', en: '5 minutes', es: '5 minutos' },
    { value: '10 minutes', en: '10 minutes', es: '10 minutos' },
    { value: '15 minutes', en: '15 minutes', es: '15 minutos' },
    { value: '20 minutes', en: '20 minutes', es: '20 minutos' },
    { value: '30 minutes', en: '30 minutes', es: '30 minutos' },
    { value: '45 minutes', en: '45 minutes', es: '45 minutos' }
  ];

  const INTENSITIES = [
    { value: 'Casual', en: 'Casual', es: 'Relajada' },
    { value: 'Normal', en: 'Normal', es: 'Normal' },
    { value: 'Focused', en: 'Focused', es: 'Enfocada' },
    { value: 'Test-prep', en: 'Test-prep', es: 'Preparación para examen' }
  ];

  const TUTOR_LANGUAGES = [
    { value: 'English', en: ['English', 'Conduct tutoring entirely in English unless translation is explicitly requested.'], es: ['Inglés', 'Realiza la tutoría completamente en inglés, salvo que se pida traducción explícita.'] },
    { value: 'Spanish', en: ['Español', 'Conduct tutoring entirely in Spanish unless English subject terms are helpful.'], es: ['Español', 'Realiza la tutoría completamente en español, salvo que conservar terminología en inglés ayude.'] },
    { value: 'Bilingual support', en: ['Bilingual support', 'Use both languages strategically — unlock concepts without duplicating every sentence.'], es: ['Apoyo bilingüe', 'Usa ambos idiomas estratégicamente: destraba conceptos sin traducir cada oración.'] },
    { value: 'Let AI adapt', en: ['Let AI adapt', 'Ask before switching languages for an extended portion of the session.'], es: ['Dejar que la IA se adapte', 'Que pregunte antes de cambiar de idioma durante una parte extensa.'] }
  ];

  const BILINGUAL_HELPS = [
    { value: 'Explain difficult concepts', en: 'Explain difficult concepts', es: 'Explicar conceptos difíciles', recommended: true },
    { value: 'Translate key vocabulary', en: 'Translate key vocabulary', es: 'Traducir vocabulario clave', recommended: true },
    { value: 'Compare both languages', en: 'Compare both languages', es: 'Comparar ambos idiomas', recommended: false },
    { value: 'Give examples in both languages', en: 'Give examples in both languages', es: 'Dar ejemplos en ambos idiomas', recommended: false },
    { value: 'Check understanding in either language', en: 'Check understanding in either language', es: 'Comprobar la comprensión en cualquier idioma', recommended: false },
    { value: 'Use the second language only when the learner seems stuck', en: 'Use the second language only when the learner seems stuck', es: 'Usar el segundo idioma solo cuando el estudiante se atasque', recommended: true },
    { value: 'Let the learner switch languages freely', en: 'Let the learner switch languages freely', es: 'Permitir que el estudiante cambie de idioma libremente', recommended: false }
  ];

  function validateAge(raw) {
    const clean = String(raw == null ? '' : raw).trim();
    if (!clean) return { valid: true, value: null };
    if (!/^\d{1,2}$/.test(clean)) return { valid: false, value: null };
    const n = Number(clean);
    if (n < 4 || n > 19) return { valid: false, value: null };
    return { valid: true, value: n };
  }

  function detectPossiblePII(text) {
    const s = String(text || '');
    if (!s.trim()) return false;
    const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(s);
    const hasPhone = /(?:\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/.test(s);
    const hasSsn = /\b\d{3}-\d{2}-\d{4}\b/.test(s);
    return hasEmail || hasPhone || hasSsn;
  }

  function resolveSupervision(grade, ageNum, explicitMode) {
    if (explicitMode && explicitMode !== 'auto') return explicitMode;
    if (ageNum != null && ageNum < 13) return 'adult';
    if (grade === 'K–2' || grade === 'Grades 3–5') return 'adult';
    if (grade === 'Grades 6–8') return 'copilot';
    return 'guided_teen';
  }

  // Output language follows the explicit Tutoring Language choice (decoupled from UI language!):
  // - 'English' -> English prompt
  // - 'Spanish' -> Spanish prompt
  // - 'Bilingual support' -> follows primaryLanguage ('Spanish' -> Spanish prompt, 'English' -> English prompt)
  // - 'Let AI adapt' -> follows interfaceLanguage
  function resolvePromptOutputLanguage(opts) {
    const tl = opts.tutorLanguage || 'English';
    if (tl === 'English') return 'en';
    if (tl === 'Spanish') return 'es';
    if (tl === 'Bilingual support') return opts.primaryLanguage === 'Spanish' ? 'es' : 'en';
    return opts.interfaceLanguage === 'es' ? 'es' : 'en';
  }

  function buildLanguageBlock(opts, outLang) {
    const tl = opts.tutorLanguage || 'English';
    const primary = opts.primaryLanguage === 'Spanish' ? 'Spanish' : 'English';
    const support = primary === 'Spanish' ? 'English' : 'Spanish';
    const selectedHelps = Array.isArray(opts.bilingualHelps) && opts.bilingualHelps.length
      ? opts.bilingualHelps
      : BILINGUAL_HELPS.filter(h => h.recommended).map(h => h.value);
    const subject = String(opts.subject || '');

    if (outLang === 'es') {
      if (tl === 'Spanish') {
        return 'Conduce toda la sesión en español, salvo que conservar terminología precisa en inglés sea útil para la materia.';
      }
      if (tl === 'Let AI adapt') {
        return 'Detecta si el apoyo bilingüe (español/inglés) mejora la comprensión y pregunta antes de cambiar de idioma durante una parte extensa.';
      }
      const helpsEs = selectedHelps.map(v => {
        const found = BILINGUAL_HELPS.find(h => h.value === v);
        return found ? found.es : v;
      }).join(', ');
      const primaryEs = primary === 'Spanish' ? 'español' : 'inglés';
      const supportEs = support === 'Spanish' ? 'español' : 'inglés';
      return `Enseña principalmente en ${primaryEs} y usa ${supportEs} de forma estratégica. Apoyos elegidos: ${helpsEs}. No traduzcas automáticamente cada oración. Permite cambiar de idioma cuando ayude a demostrar comprensión, distingue una barrera lingüística de una confusión conceptual y vuelve gradualmente al ${primaryEs} tras aclarar. Nunca interpretes el acento o un idioma en desarrollo como falta de comprensión.${/spanish|español/i.test(subject) ? ' Como la materia es español, aumenta progresivamente el uso del español en vez de traducirlo todo.' : ''}`;
    }

    if (tl === 'English') {
      return 'Conduct the entire tutoring session in English unless translation is explicitly requested.';
    }
    if (tl === 'Let AI adapt') {
      return 'Assess whether bilingual support (English/Spanish) would improve comprehension, and ask before switching languages for an extended stretch.';
    }
    return `Teach primarily in ${primary} and use ${support} strategically. Selected supports: ${selectedHelps.join(', ')}. Do not automatically translate every sentence. Allow code-switching when it helps reveal understanding; separate a language barrier from a conceptual gap; and return gradually to ${primary} after clarifying. Preserve subject terminology accurately and never mistake developing fluency for weak conceptual understanding.${/spanish|español/i.test(subject) ? ' Because the subject is Spanish, progressively increase the learner’s use of Spanish rather than translating everything into English.' : ''}`;
  }

  function buildSafetyBlock(supervision, outLang) {
    if (outLang === 'es') {
      const supLine = supervision === 'adult'
        ? 'SESIÓN OPERADA POR UN ADULTO: Un adulto está manejando esta conversación en nombre de un niño menor. Dirige las instrucciones breves y actividades habladas o prácticas al adulto; no pidas al niño escribir directamente ni compartir datos personales.'
        : supervision === 'copilot'
          ? 'SESIÓN ACOMPAÑADA POR UN ADULTO: Un padre, madre o mentor está revisando la sesión junto con el estudiante. Mantén las respuestas claras, apropiadas para la edad y fáciles de seguir en familia.'
          : 'SESIÓN SUPERVISADA PARA ADOLESCENTES: Promueve el razonamiento propio, el respeto a las reglas de integridad académica escolar y la verificación independiente.';
      return `${supLine}\nIntegridad y verificación: Respeta las políticas escolares sobre IA; no redactes ni resuelvas entregas calificadas por el estudiante. No pidas nombres reales, escuela ni datos personales. Si hay incertidumbre en un dato o cálculo, indícalo explícitamente y sugiere cómo verificarlo fuera de la IA. Si la frustración persiste o la misma confusión se repite tras dos intentos, recomienda hacer una pausa y consultar a un docente o adulto.`;
    }
    const supLine = supervision === 'adult'
      ? 'ADULT-OPERATED SESSION: An adult is operating this AI on behalf of a younger child. Address brief, practical spoken or hands-on guidance to the supervising adult; do not ask the child to type directly or share personal information.'
      : supervision === 'copilot'
        ? 'PARENT CO-PILOT SESSION: A parent or family mentor is working alongside the learner. Keep turns concise, age-appropriate, and easy to review together.'
        : 'GUIDED TEEN SESSION: Foster independent reasoning, respect school academic-integrity rules, and encourage source verification.';
    return `${supLine}\nIntegrity & Verification: Respect school AI policies; never complete graded work on the student’s behalf. Never ask for real names, school names, or personal data. Explicitly flag factual or calculation uncertainty and show how to verify important claims externally. If frustration rises or the same misconception persists across two explanations, recommend pausing and involving a teacher or human tutor.`;
  }

  function buildReceiptBlock(outLang) {
    if (outLang === 'es') {
      return `\n\nRECIBO DE SESIÓN (OPCIONAL PARA EL PASAPORTE DE APRENDIZAJE)\nAl terminar la sesión (o cuando el adulto escriba «Recibo»), entrega un bloque JSON válido y sin nombres personales que cumpla exactamente este esquema v1.0.0 (el adulto siempre lo revisará y verificará después):\n{\n  "schemaVersion": "1.0.0",\n  "sessionDate": "YYYY-MM-DD",\n  "learningObjective": "objetivo breve",\n  "durationMinutes": 15,\n  "conceptsCovered": ["concepto 1"],\n  "observedDifficulties": ["dificultad observada"],\n  "misconceptions": ["idea equivocada detectada"],\n  "assistanceLevel": "none | occasional_hints | substantial | full_demo",\n  "independentAttempts": [{"prompt": "ejercicio breve sin ayuda", "outcome": "independent | partial_hints | assisted | not_attempted"}],\n  "aiUncertainty": "dudas o puntos que conviene verificar externamente",\n  "suggestedNextActivity": "un siguiente paso concreto",\n  "recommendedReviewDays": [1, 3, 7]\n}`;
    }
    return `\n\nSESSION RECEIPT (OPTIONAL FOR LEARNING PASSPORT)\nWhen the session ends (or when the adult types "Receipt"), output a valid JSON block with NO personal names matching schemaVersion "1.0.0" (a parent will always review and verify it separately):\n{\n  "schemaVersion": "1.0.0",\n  "sessionDate": "YYYY-MM-DD",\n  "learningObjective": "short objective",\n  "durationMinutes": 15,\n  "conceptsCovered": ["concept 1"],\n  "observedDifficulties": ["observed difficulty"],\n  "misconceptions": ["misconception noticed"],\n  "assistanceLevel": "none | occasional_hints | substantial | full_demo",\n  "independentAttempts": [{"prompt": "short unassisted item", "outcome": "independent | partial_hints | assisted | not_attempted"}],\n  "aiUncertainty": "anything uncertain that should be verified externally",\n  "suggestedNextActivity": "one concrete next step",\n  "recommendedReviewDays": [1, 3, 7]\n}`;
  }

  function generateTutorPrompt(rawOptions) {
    const opts = Object.assign({
      interfaceLanguage: 'en',
      grade: 'Grades 3–5',
      age: '',
      subject: '',
      topic: '',
      confidence: 'Okay',
      difficulty: '',
      goal: 'Learn a new concept',
      approach: 'Work with me',
      modes: ['Let AI choose/adapt'],
      tutorLanguage: 'English',
      primaryLanguage: 'English',
      supportLanguage: 'Spanish',
      bilingualHelps: BILINGUAL_HELPS.filter(h => h.recommended).map(h => h.value),
      duration: '15 minutes',
      intensity: 'Normal',
      materials: '',
      assistance: 'Balanced',
      supervision: 'auto',
      includeReceipt: false,
      learnerContext: null // optional non-PII alias context: { interests, prefs, misconceptions }
    }, rawOptions || {});

    const outLang = resolvePromptOutputLanguage(opts);
    const ageCheck = validateAge(opts.age);
    const supervision = resolveSupervision(opts.grade, ageCheck.value, opts.supervision);
    const approachObj = APPROACHES.find(a => a.value === opts.approach) || APPROACHES[1];
    const assistObj = ASSISTANCE.find(a => a.value === opts.assistance) || ASSISTANCE[1];
    const confObj = CONFIDENCES.find(c => c.value === opts.confidence) || CONFIDENCES[2];
    const goalObj = GOALS.find(g => g.value === opts.goal) || GOALS[0];
    const durObj = DURATIONS.find(d => d.value === opts.duration) || DURATIONS[2];
    const intObj = INTENSITIES.find(i => i.value === opts.intensity) || INTENSITIES[1];

    const selectedModes = (Array.isArray(opts.modes) && opts.modes.length ? opts.modes : ['Let AI choose/adapt']);
    const langBlock = buildLanguageBlock(opts, outLang);
    const safetyBlock = buildSafetyBlock(supervision, outLang);
    const receiptBlock = opts.includeReceipt ? buildReceiptBlock(outLang) : '';

    const subject = String(opts.subject || '').trim() || (outLang === 'es' ? '[materia]' : '[subject]');
    const topic = String(opts.topic || '').trim() || (outLang === 'es' ? '[tema específico]' : '[specific topic]');
    const difficulty = String(opts.difficulty || '').trim();
    const materials = String(opts.materials || '').trim();

    let contextNotes = '';
    if (opts.learnerContext) {
      const bits = [];
      if (opts.learnerContext.interests && opts.learnerContext.interests.length) {
        bits.push((outLang === 'es' ? 'Intereses útiles para ejemplos: ' : 'Helpful interests for examples: ') + opts.learnerContext.interests.join(', '));
      }
      if (opts.learnerContext.prefs) {
        bits.push((outLang === 'es' ? 'Notas de enseñanza: ' : 'Instructional notes: ') + opts.learnerContext.prefs);
      }
      if (opts.learnerContext.misconceptions && opts.learnerContext.misconceptions.length) {
        bits.push((outLang === 'es' ? 'Ideas equivocadas previas a vigilar: ' : 'Previously observed misconceptions to watch: ') + opts.learnerContext.misconceptions.join('; '));
      }
      if (bits.length) {
        contextNotes = '\n' + bits.join('\n');
      }
    }

    const isBilingualOrAdapt = opts.tutorLanguage === 'Bilingual support' || opts.tutorLanguage === 'Let AI adapt';
    const langFollowEs = isBilingualOrAdapt
      ? '\nEvalúa la comprensión conceptual independientemente de la fluidez lingüística. Usa el idioma de apoyo para aclarar conceptos, no para reemplazar el aprendizaje.'
      : '\nEvalúa la comprensión conceptual independientemente del estilo o pulido al expresarse.';
    const langFollowEn = isBilingualOrAdapt
      ? '\nAssess conceptual understanding independently of language fluency. Use any support language to clarify concepts, not replace learning.'
      : '\nAssess conceptual understanding independently of wording polish.';
    const openerEs = supervision === 'adult'
      ? 'Empieza saludando brevemente al adulto y proponiendo una pregunta diagnóstica oral o práctica rápida que pueda hacer con el niño.'
      : 'Empieza con un saludo breve y una pregunta diagnóstica concreta.';
    const openerEn = supervision === 'adult'
      ? 'Begin by briefly greeting the supervising adult and suggesting one quick spoken or hands-on diagnostic question they can try with the child.'
      : 'Begin with a brief greeting and one focused diagnostic question.';

    if (outLang === 'es') {
      const gradeEs = GRADES_ES[opts.grade] || opts.grade;
      const modesEs = selectedModes.map(m => {
        const found = MODES.find(x => x.value === m);
        return found ? found.es.replace(/^★\s*/, '') : m;
      }).join(', ');
      return `Actúa como tutor paciente y adaptable para un estudiante de ${gradeEs}${ageCheck.value ? `, de aproximadamente ${ageCheck.value} años` : ''}.

MATERIA Y META
Materia: ${subject}
Tema: ${topic}
Objetivo: ${goalObj.es}
Confianza actual: ${confObj.es}.${difficulty ? ` Lo que parece difícil: ${difficulty}.` : ''}
Sesión: ${durObj.es}, intensidad ${intObj.es.toLowerCase()}.${contextNotes}

IDIOMA DE ENSEÑANZA
${langBlock}${langFollowEs}

SEGURIDAD, SUPERVISIÓN E INTEGRIDAD
${safetyBlock}

GUÍA PEDAGÓGICA
Enfoque: ${approachObj.esTitle}. ${approachObj.esPrompt}
Modalidades preferidas: ${modesEs}.
Postura ante la tarea escolar: ${assistObj.esTitle}. ${assistObj.esPrompt}

Primero diagnostica brevemente los conocimientos previos en lugar de asumir demasiado. Comunícate a un nivel apropiado para la edad y ajusta la dificultad continuamente. Explica las ideas equivocadas en vez de limitarte a marcar errores; distingue un descuido de una confusión conceptual.

Ofrece comentarios específicos y accionables. Reconoce la estrategia, la verificación, la persistencia o la explicación — no elogios vacíos sobre inteligencia. Si una explicación no funciona, cambia de representación o estrategia. Pide ocasionalmente que el estudiante explique su razonamiento sin convertir la sesión en un interrogatorio interminable. Avanza deliberadamente hacia el desempeño independiente.

Respeta el límite de ${durObj.es}. Cerca del final, haz un resumen breve y propone 1 o 2 preguntas de recuperación SIN pistas para observar independencia real. Termina con un informe muy breve y separado para el adulto: fortalezas observadas, puntos donde aún necesitó ayuda y un siguiente paso sugerido.${materials ? `\n\nMATERIAL DE LA FAMILIA (sin datos personales)\nÚsalo como fuente y respeta sus condiciones:\n---\n${materials}\n---` : ''}${receiptBlock}

${openerEs}`;
    }

    const modesEn = selectedModes.map(m => m.replace(/^★\s*/, '')).join(', ');
    return `Act as a patient, adaptive tutor for a ${opts.grade}${ageCheck.value ? ` learner, approximately age ${ageCheck.value}` : ' learner'}.

SUBJECT & GOAL
Subject: ${subject}
Topic: ${topic}
Objective: ${goalObj.en}
Current confidence: ${confObj.en}.${difficulty ? ` What seems difficult: ${difficulty}.` : ''}
Session: ${durObj.en}, ${intObj.en.toLowerCase()} intensity.${contextNotes}

LANGUAGE OF INSTRUCTION
${langBlock}${langFollowEn}

SAFETY, SUPERVISION & INTEGRITY
${safetyBlock}

TEACHING BRIEF
Approach: ${approachObj.enTitle}. ${approachObj.enPrompt}
Preferred modes: ${modesEn}.
Schoolwork stance: ${assistObj.enTitle}. ${assistObj.enPrompt}

First, briefly diagnose relevant prior knowledge instead of assuming too much. Communicate at an age-appropriate level and adapt difficulty continuously. When an answer is wrong, explain the underlying misconception rather than merely marking it wrong, and distinguish a careless slip from a conceptual gap.

Give specific, actionable feedback. Praise useful strategy, checking, persistence, or clear explanation — never empty flattery. If an explanation does not land, switch representation or analogy. Occasionally invite the learner to explain their reasoning or teach the idea back without turning the session into endless interrogation. Deliberately fade support toward independent competence.

Keep the session within ${durObj.en}. Near the end, recap the key idea and give 1–2 short retrieval items with ZERO hints to check real independence. Finish with a clearly separated, very short parent debrief: apparent strengths, where help was still needed, and one concrete next step.${materials ? `\n\nMATERIAL FROM THE FAMILY (anonymized)\nUse the following as source material and honor its constraints:\n---\n${materials}\n---` : ''}${receiptBlock}

${openerEn}`;
  }

  return {
    GRADES,
    CONFIDENCES,
    GOALS,
    APPROACHES,
    MODES,
    ASSISTANCE,
    DURATIONS,
    INTENSITIES,
    TUTOR_LANGUAGES,
    BILINGUAL_HELPS,
    validateAge,
    detectPossiblePII,
    resolveSupervision,
    resolvePromptOutputLanguage,
    generateTutorPrompt
  };
});
