/* AI Learning Playbook — Verified Research, Provider Policies, Modes, Voice, Glossary */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AIP = root.AIP || {};
    root.AIP.CONTENT = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PROVIDERS = [
    {
      id: 'chatgpt',
      name: 'ChatGPT (OpenAI)',
      url: 'https://chatgpt.com/',
      policyUrl: 'https://help.openai.com/en/articles/8313401-is-chatgpt-safe-for-all-ages',
      controlsUrl: 'https://help.openai.com/en/articles/12315553-parental-controls-in-chatgpt',
      en: {
        minAge: '13+ (or local digital consent age); parental permission required ages 13–17',
        under13: 'Not intended for personal use under 13. An adult must operate the account and session.',
        controls: 'Linked teen accounts (13–17) offer Parental Controls (quiet hours, voice/study settings, safety alerts). Study Mode available.',
        reviewed: 'Reviewed Nov. 2026'
      },
      es: {
        minAge: '13+ (o edad local de consentimiento digital); se requiere permiso parental entre 13 y 17 años',
        under13: 'No está destinado a uso personal de menores de 13 años. Un adulto debe manejar la cuenta y la sesión.',
        controls: 'Las cuentas vinculadas de adolescentes (13–17) ofrecen controles parentales (horarios de descanso, ajustes de voz/estudio, alertas). Modo de estudio disponible.',
        reviewed: 'Revisado nov. 2026'
      }
    },
    {
      id: 'claude',
      name: 'Claude (Anthropic)',
      url: 'https://claude.ai/',
      policyUrl: 'https://www.anthropic.com/legal',
      controlsUrl: 'https://www.anthropic.com/legal',
      en: {
        minAge: '18+ (or legal age of majority in your jurisdiction) for consumer accounts',
        under13: 'Consumer Claude accounts are strictly 18+. Parents/educators who are 18+ may use Claude themselves to prepare lessons or run adult-operated sessions, never creating a minor account.',
        controls: 'No consumer minor accounts; Anthropic enforces 18+ age requirements on consumer plans.',
        reviewed: 'Reviewed Nov. 2026'
      },
      es: {
        minAge: '18+ (o mayoría de edad legal en tu jurisdicción) para cuentas de consumidor',
        under13: 'Las cuentas de consumidor de Claude son estrictamente para mayores de 18 años. Adultos mayores de 18 pueden usarlo para preparar sesiones o conducirlas ellos mismos, nunca creando cuentas para menores.',
        controls: 'Sin cuentas de consumidor para menores; Anthropic aplica el requisito de 18+ en planes personales.',
        reviewed: 'Revisado nov. 2026'
      }
    },
    {
      id: 'gemini',
      name: 'Gemini (Google)',
      url: 'https://gemini.google.com/',
      policyUrl: 'https://support.google.com/gemini/answer/13594961',
      controlsUrl: 'https://families.google/familylink/',
      en: {
        minAge: '13+ for personal Google accounts (higher in some countries, e.g., 14–16 in parts of Europe)',
        under13: 'In supported regions (excluding EEA, UK, and Switzerland), parents can optionally enable Gemini on supervised Family Link accounts with guardrails and restricted features.',
        controls: 'Family Link lets parents toggle Gemini access on/off; advanced/18+ features remain restricted on supervised accounts.',
        reviewed: 'Reviewed Nov. 2026'
      },
      es: {
        minAge: '13+ para cuentas personales de Google (mayor en algunos países, p. ej. 14–16 en partes de Europa)',
        under13: 'En regiones compatibles (excluyendo EEE, Reino Unido y Suiza), los padres pueden habilitar opcionalmente Gemini en cuentas supervisadas de Family Link con protecciones y funciones limitadas.',
        controls: 'Family Link permite activar o desactivar el acceso a Gemini; funciones avanzadas o para mayores de 18 permanecen restringidas.',
        reviewed: 'Revisado nov. 2026'
      }
    }
  ];

  const LEARNING_PRINCIPLES = [
    {
      en: ['Retrieval practice', 'Pulling knowledge from memory strengthens long-term retention far more than rereading (Roediger & Karpicke, 2006).'],
      es: ['Práctica de recuperación', 'Recordar desde la memoria fortalece la retención a largo plazo mucho más que releer (Roediger y Karpicke, 2006).']
    },
    {
      en: ['Spaced learning', 'Returning to ideas across days and weeks beats massed cramming across hundreds of trials (Cepeda et al., 2006).'],
      es: ['Aprendizaje espaciado', 'Volver a las ideas a lo largo de días y semanas supera al estudio intensivo en una sola noche (Cepeda et al., 2006).']
    },
    {
      en: ['Worked examples & fading', 'Studying a clear model before carrying full problem load helps novices, provided support fades toward independence (Renkl, 2014).'],
      es: ['Ejemplos resueltos y desvanecimiento', 'Estudiar un modelo claro antes de asumir toda la carga ayuda al principiante, siempre que el apoyo disminuya gradualmente (Renkl, 2014).']
    },
    {
      en: ['Guardrails against offloading', 'Unconstrained answer-giving boosts assisted scores while hurting later unassisted performance (Bastani et al., 2025).'],
      es: ['Límites contra la delegación cognitiva', 'Dar respuestas sin estructura sube el puntaje con ayuda pero perjudica el desempeño posterior sin ayuda (Bastani et al., 2025).']
    },
    {
      en: ['Formative assessment', 'Frequent, low-stakes checks reveal misconceptions early so teaching adapts to what is actually missing (Black & Wiliam, 1998).'],
      es: ['Evaluación formativa', 'Comprobaciones breves y de bajo riesgo revelan confusiones a tiempo para adaptar lo que se enseña después (Black y Wiliam, 1998).']
    },
    {
      en: ['Specific, actionable feedback', 'Effective feedback names the exact gap and the next concrete step — not empty praise (EEF Feedback Guidance).'],
      es: ['Comentarios específicos y útiles', 'La retroalimentación eficaz señala la brecha concreta y el siguiente paso, no elogios vacíos (Guía EEF).']
    },
    {
      en: ['Metacognition', 'Planning, monitoring, and evaluating one’s own understanding helps learners notice when they truly know something (EEF / Dunlosky et al., 2013).'],
      es: ['Metacognición', 'Planear, supervisar y evaluar el propio aprendizaje ayuda a detectar cuándo se domina de verdad una idea (EEF / Dunlosky et al., 2013).']
    },
    {
      en: ['Interleaving', 'Mixing related problem types forces the learner to choose the right strategy rather than repeating one recipe mechanically.'],
      es: ['Práctica intercalada', 'Mezclar tipos de problemas relacionados obliga a elegir la estrategia adecuada en vez de repetir una receta.' ]
    },
    {
      en: ['Teach-back & deep questions', 'Explaining why, how, and what changes exposes hidden gaps immediately and builds durable understanding.'],
      es: ['Explícalo tú y preguntas profundas', 'Explicar por qué, cómo y qué cambia saca a la luz vacíos ocultos y consolida la comprensión.']
    }
  ];

  const RESEARCH_STUDIES = [
    {
      id: 'bastani-2025',
      tier: 'peer_reviewed',
      year: '2025',
      url: 'https://www.pnas.org/doi/10.1073/pnas.2422633122',
      en: {
        citation: 'Bastani et al. (2025) · PNAS',
        headline: 'Unstructured AI acts as a crutch when guardrails are removed',
        summary: 'In a field experiment with nearly 1,000 high school math students, students using standard GPT-4 scored 48% higher on practice problems with AI present — but scored 17% WORSE than peers who practiced without AI once the tool was removed on an unassisted exam. A safeguarded tutor version prevented the harm, though it did not outperform human-designed practice on the final test.',
        takeaway: 'Never confuse assisted homework completion with independent competence. Always verify unassisted performance.'
      },
      es: {
        citation: 'Bastani et al. (2025) · PNAS',
        headline: 'La IA sin estructura funciona como muleta cuando se retira la ayuda',
        summary: 'En un experimento de campo con casi 1,000 estudiantes de matemáticas de secundaria, quienes usaron GPT-4 estándar obtuvieron 48% mejores resultados en práctica con IA, pero rindieron 17% PEOR que sus compañeros sin IA en el examen sin ayuda. Una versión con salvaguardas pedagógicas evitó el daño, aunque no superó la práctica sin IA en la prueba final.',
        takeaway: 'Nunca confundas tareas terminadas con ayuda con dominio independiente. Verifica siempre el desempeño sin IA.'
      }
    },
    {
      id: 'kestin-2025',
      tier: 'peer_reviewed',
      year: '2025',
      url: 'https://www.nature.com/articles/s41598-025-97652-6',
      en: {
        citation: 'Kestin et al. (2025) · Scientific Reports',
        headline: 'Pedagogically engineered AI tutor outperformed an active-learning college physics lesson',
        summary: 'In a randomized controlled trial in college physics, students using a carefully scaffolded AI tutor spent a median of 49 minutes (vs. ~60 minutes in class) and achieved more than twice the median immediate learning gain.',
        takeaway: 'Caveat: one university course, one purpose-built tutor, immediate post-test only. It shows pedagogical design matters — not that generic chatbots automatically outperform classrooms.'
      },
      es: {
        citation: 'Kestin et al. (2025) · Scientific Reports',
        headline: 'Un tutor de IA diseñado pedagógicamente superó una clase activa de física universitaria',
        summary: 'En un ensayo controlado aleatorizado de física universitaria, los estudiantes con un tutor de IA cuidadosamente estructurado dedicaron una mediana de 49 minutos (frente a ~60 en clase) y lograron más del doble de ganancia mediana inmediata.',
        takeaway: 'Precaución: un solo curso universitario, un tutor diseñado específicamente y medición inmediata. Demuestra que el diseño pedagógico importa, no que cualquier chatbot supere al aula.'
      }
    },
    {
      id: 'k12-its-2025',
      tier: 'peer_reviewed',
      year: '2025',
      url: 'https://www.nature.com/articles/s41539-025-00320-7',
      en: {
        citation: 'Systematic Review (2025) · npj Science of Learning',
        headline: 'K–12 AI intelligent tutoring shows positive average effects, with major evidence gaps',
        summary: 'A systematic review of AI-driven intelligent tutoring systems in K–12 found generally positive learning outcomes compared to business-as-usual instruction, but smaller or unclear advantages against other structured tutoring software.',
        takeaway: 'The authors call for longer-term retention studies and broader K–12 diversity. AI tutoring is a promising supplement, not a proven universal replacement for teachers.'
      },
      es: {
        citation: 'Revisión sistemática (2025) · npj Science of Learning',
        headline: 'Los tutores inteligentes con IA en K–12 muestran resultados positivos, con vacíos importantes',
        summary: 'Una revisión sistemática en educación K–12 halló resultados generalmente positivos frente a la enseñanza habitual, pero ventajas menos claras frente a otro software estructurado de tutoría.',
        takeaway: 'Los autores piden estudios más largos sobre retención y mayor diversidad escolar. La IA es un apoyo prometedor, no un reemplazo universal probado de los docentes.'
      }
    },
    {
      id: 'gerlich-2025',
      tier: 'peer_reviewed',
      year: '2025',
      url: 'https://doi.org/10.3390/soc15010006',
      en: {
        citation: 'Gerlich (2025) · Societies (cross-sectional survey)',
        headline: 'Frequent AI use correlates with cognitive offloading and lower critical-thinking scores',
        summary: 'Survey and interview research (n = 666) found a significant negative correlation between frequent AI tool reliance and critical-thinking scores, mediated by cognitive offloading — especially among younger participants.',
        takeaway: 'Caveat: observational/correlational study, not causal proof — but a clear warning to keep learners questioning, verifying, and generating their own reasoning.'
      },
      es: {
        citation: 'Gerlich (2025) · Societies (estudio transversal)',
        headline: 'El uso frecuente de IA se correlaciona con delegación cognitiva y menor pensamiento crítico',
        summary: 'Una investigación con encuestas y entrevistas (n = 666) halló una correlación negativa significativa entre la dependencia frecuente de herramientas de IA y el pensamiento crítico, mediada por la delegación cognitiva.',
        takeaway: 'Precaución: estudio correlacional, no prueba causal — pero es una advertencia clara para que el estudiante cuestione, verifique y razone por sí mismo.'
      }
    },
    {
      id: 'kosmyna-2025',
      tier: 'preprint',
      year: '2025',
      url: 'https://arxiv.org/abs/2506.08872',
      en: {
        citation: 'Kosmyna et al. (2025) · arXiv Preprint (MIT Media Lab)',
        headline: 'Preliminary EEG essay study flags potential "cognitive debt" when starting with an LLM',
        summary: 'A small preliminary lab study (54 adults across four essay sessions) observed lower neural connectivity and weaker recall of one’s own writing among participants who started essays with ChatGPT compared to writing unassisted first.',
        takeaway: 'Labelled Preliminary / Preprint: not yet peer-reviewed, small adult sample. Still supports a sensible family rule: think and outline first before inviting AI feedback.'
      },
      es: {
        citation: 'Kosmyna et al. (2025) · Preprint arXiv (MIT Media Lab)',
        headline: 'Estudio preliminar con EEG advierte posible «deuda cognitiva» al redactar desde cero con un LLM',
        summary: 'Un estudio preliminar de laboratorio (54 adultos en cuatro sesiones de ensayo) observó menor conectividad neuronal y menor recuerdo del propio texto en quienes comenzaron escribiendo con ChatGPT frente a quienes redactaron primero sin ayuda.',
        takeaway: 'Etiquetado Preliminar / Preprint: aún sin revisión por pares y con muestra adulta pequeña. Aun así respalda una regla sensata: pensar y bosquejar primero antes de pedir ayuda a la IA.'
      }
    },
    {
      id: 'foundational-pack',
      tier: 'peer_reviewed',
      year: '1998–2014',
      url: 'https://doi.org/10.1177/1529100612453266',
      en: {
        citation: 'Dunlosky et al. (2013); Roediger & Karpicke (2006); Cepeda et al. (2006); Renkl (2014); Black & Wiliam (1998)',
        headline: 'Foundational learning-science pillars behind this playbook',
        summary: 'Decades of peer-reviewed cognitive and educational psychology consistently rank practice testing (retrieval) and distributed practice (spacing) as high-utility strategies, paired with worked examples that fade into independent practice and formative feedback.',
        takeaway: 'AI changes the delivery speed, not how human memory consolidates. This playbook wraps AI around proven human-learning mechanisms.'
      },
      es: {
        citation: 'Dunlosky et al. (2013); Roediger y Karpicke (2006); Cepeda et al. (2006); Renkl (2014); Black y Wiliam (1998)',
        headline: 'Pilares consolidados de la ciencia del aprendizaje detrás de esta guía',
        summary: 'Décadas de investigación revisada por pares sitúan la práctica de recuperación y el repaso espaciado entre las estrategias más eficaces, junto con ejemplos resueltos con desvanecimiento gradual y evaluación formativa.',
        takeaway: 'La IA cambia la velocidad de respuesta, no cómo consolida recuerdos el cerebro humano. Esta guía envuelve la IA en mecanismos probados de aprendizaje.'
      }
    }
  ];

  const EXTRA_CITATIONS = [
    { label: 'Roediger & Karpicke (2006) — Retrieval practice (PubMed)', url: 'https://pubmed.ncbi.nlm.nih.gov/16507066/' },
    { label: 'Cepeda et al. (2006) — Distributed practice meta-analysis (PubMed)', url: 'https://pubmed.ncbi.nlm.nih.gov/16719566/' },
    { label: 'Renkl (2014) — Example-based learning (DOI)', url: 'https://doi.org/10.1111/cogs.12086' },
    { label: 'Black & Wiliam (1998) — Formative assessment (DOI)', url: 'https://doi.org/10.1080/0969595980050102' },
    { label: 'IES / What Works Clearinghouse Practice Guide', url: 'https://ies.ed.gov/ncee/wwc/PracticeGuide/1' },
    { label: 'EEF Feedback Guidance', url: 'https://educationendowmentfoundation.org.uk/education-evidence/guidance-reports/feedback/' },
    { label: 'EEF Metacognition & Self-Regulation', url: 'https://educationendowmentfoundation.org.uk/education-evidence/teaching-learning-toolkit/metacognition-and-self-regulation' }
  ];

  const POLICY_BETS = {
    elSalvador: {
      en: {
        place: 'EL SALVADOR',
        title: 'Integrate & measure',
        stamp: 'Program report · Encouraging signal, not causal proof',
        bullets: [
          '1,198 volunteer students in 171 public schools took PISA for Schools.',
          "Reading, math, and science results were above El Salvador's national average and comparable to Germany and Sweden's PISA 2022 averages.",
          'The broader modernization program bundles AI tutoring with teacher support, materials, assessment, monitoring, and technology.'
        ],
        caution: 'This was not a controlled experiment isolating AI. It cannot prove AI caused the gains, and it predates and is distinct from later nationwide xAI/Grok announcements.',
        links: [
          { label: 'Pilot report · Sept. 5, 2026', url: 'https://www.diarioelsalvador.com/depais/estudiantes-salvadorenos-alcanzan-resultados-comparables-con-alemania-y-suecia-en-evaluacion-internacional/849754' },
          { label: 'World Bank program · Mar. 31, 2026', url: 'https://www.worldbank.org/en/news/press-release/2026/03/31/banco-mundial-apoya-modernizacion-educativa-el-salvador-habilidades-ampliar-empleo' }
        ]
      },
      es: {
        place: 'EL SALVADOR',
        title: 'Integrar y medir',
        stamp: 'Informe de programa · Señal alentadora, no prueba causal',
        bullets: [
          '1,198 estudiantes voluntarios de 171 escuelas públicas participaron en PISA for Schools.',
          'Los resultados de lectura, matemáticas y ciencias superaron el promedio nacional de El Salvador y fueron comparables con Alemania y Suecia en PISA 2022.',
          'El programa amplio combina tutoría con IA, apoyo docente, materiales, evaluación, seguimiento y tecnología.'
        ],
        caution: 'No fue un experimento controlado que aislara el efecto de la IA. No demuestra causalidad y es anterior y distinto del acuerdo posterior con xAI/Grok.',
        links: [
          { label: 'Informe piloto · 5 sep. 2026', url: 'https://www.diarioelsalvador.com/depais/estudiantes-salvadorenos-alcanzan-resultados-comparables-con-alemania-y-suecia-en-evaluacion-internacional/849754' },
          { label: 'Programa Banco Mundial · 31 mar. 2026', url: 'https://www.worldbank.org/en/news/press-release/2026/03/31/banco-mundial-apoya-modernizacion-educativa-el-salvador-habilidades-ampliar-empleo' }
        ]
      }
    },
    nyc: {
      en: {
        place: 'NEW YORK CITY',
        title: 'Pause & restrict',
        stamp: 'District policy · One-year moratorium (2026–27)',
        bullets: [
          'Student-facing generative AI is barred in grades 2K–8, affecting nearly 600,000 students.',
          'High-school use is limited to vetted programs, career readiness, and controlled pilots.',
          'Every high-school student receives two AI-literacy modules; assistive and educational exceptions remain.'
        ],
        caution: "NYC's case: protect human interaction, independent reasoning, child development, and productive struggle while evidence matures. Counterargument: supervised, age-appropriate practice builds literacy and access.",
        links: [
          { label: 'NYCPS AI guidance · 2026', url: 'https://www.schools.nyc.gov/about-us/policies/guidance-on-artificial-intelligence' }
        ]
      },
      es: {
        place: 'NUEVA YORK (NYC)',
        title: 'Pausar y restringir',
        stamp: 'Política distrital · Moratoria de un año (2026–27)',
        bullets: [
          'La IA generativa dirigida a estudiantes está prohibida de 2K a 8.º grado (casi 600,000 estudiantes).',
          'En preparatoria se limita a programas evaluados, preparación profesional y pilotos controlados.',
          'Cada estudiante de preparatoria recibe dos módulos de alfabetización en IA; se mantienen excepciones educativas y de accesibilidad.'
        ],
        caution: 'Argumento de NYC: proteger la interacción humana, el razonamiento independiente y el esfuerzo productivo mientras crece la evidencia. Contraargumento: la práctica supervisada desarrolla criterio y equidad.',
        links: [
          { label: 'Guía de IA de NYCPS · 2026', url: 'https://www.schools.nyc.gov/about-us/policies/guidance-on-artificial-intelligence' }
        ]
      }
    }
  };

  const AGE_SUPERVISION = [
    {
      band: 'K–5',
      en: {
        title: 'Adult drives on an eligible adult account',
        body: 'The parent or grandparent operates their own eligible account, decides what gets typed, filters responses, and turns outputs into spoken or hands-on conversation. Parental supervision does NOT override a provider’s minimum-age terms — never create a personal child account where a provider prohibits it.'
      },
      es: {
        title: 'El adulto conduce desde su propia cuenta elegible',
        body: 'El padre, madre o abuelo maneja su propia cuenta elegible, decide qué escribir, filtra respuestas y convierte las ideas en conversación o actividad práctica. La supervisión parental NO sustituye ni anula la edad mínima del proveedor — nunca crees una cuenta infantil donde el servicio lo prohíba.'
      }
    },
    {
      band: '6–8',
      en: {
        title: 'Parent co-pilot',
        body: 'Sit together or stay within earshot. Review prompts and answers, compare explanations against class notes, check provider minimum-age rules (note: Claude requires 18+; ChatGPT/Gemini require 13+ or supervised frameworks where available), and talk openly about when the AI helped vs. took over.'
      },
      es: {
        title: 'El adulto acompaña como copiloto',
        body: 'Trabajen juntos o cerca. Revisen prompts y respuestas, comparen con los apuntes de clase, verifiquen la edad mínima de cada proveedor (Claude exige 18+; ChatGPT y Gemini exigen 13+ o marcos supervisados según región) y hablen sobre cuándo la IA ayudó y cuándo tomó demasiado control.'
      }
    },
    {
      band: '9–12',
      en: {
        title: 'Guided independence & verification',
        body: 'Respect provider age gates and parental consent rules (13–17 on ChatGPT/Gemini; 18+ on consumer Claude). Focus on academic integrity, source verification, avoiding cognitive offloading, and proving mastery away from the keyboard.'
      },
      es: {
        title: 'Independencia guiada y verificación',
        body: 'Respeta las edades mínimas y el consentimiento parental (13–17 en ChatGPT/Gemini; 18+ en Claude personal). Enfócate en integridad académica, verificación de fuentes, evitar la delegación cognitiva y demostrar dominio lejos de la pantalla.'
      }
    }
  ];

  const SAFETY_FAQ = [
    {
      en: {
        q: 'What should we never paste into an AI?',
        a: 'Full student names, school or student IDs, addresses, phone numbers, emails, IEP/504 or medical records, private teacher emails, account passwords, or photos showing identifying details. Summarize anonymously instead.'
      },
      es: {
        q: '¿Qué no debemos pegar nunca en una IA?',
        a: 'Nombres completos del estudiante, matrículas escolares, direcciones, teléfonos, correos, informes médicos o de educación especial (IEP/504), correos privados de docentes, contraseñas o fotos con datos identificables. Resume de forma anónima.'
      }
    },
    {
      en: {
        q: 'How do we respect school academic-integrity policies?',
        a: 'Check the syllabus or ask the teacher before using AI on graded work. If AI is prohibited on an assignment, do not use it on that assignment — use it only on separate practice problems, or skip AI entirely. Submitted work must honestly represent the student’s own thinking.'
      },
      es: {
        q: '¿Cómo respetamos las reglas escolares de integridad académica?',
        a: 'Revisa el programa o pregunta al docente antes de usar IA en tareas calificadas. Si la IA está prohibida en una entrega, no la uses ahí: úsala solo para problemas de práctica aparte o no la uses. El trabajo entregado debe reflejar honestamente el pensamiento propio del estudiante.'
      }
    },
    {
      en: {
        q: 'How do we handle AI mistakes and confident hallucinations?',
        a: 'Practice the Three-Check Habit: (1) Important fact? Ask for the source and check a primary reference. (2) Important calculation? Re-compute by hand or with a calculator. (3) Important assignment? Make sure the learner can explain every step without looking at the chat.'
      },
      es: {
        q: '¿Cómo manejamos los errores y alucinaciones seguras de la IA?',
        a: 'Practica el Hábito de las Tres Verificaciones: (1) ¿Dato importante? Pide la fuente y compruébalo en una referencia primaria. (2) ¿Cálculo importante? Verifícalo a mano o con calculadora. (3) ¿Trabajo importante? Asegúrate de que el estudiante pueda explicar cada paso sin mirar el chat.'
      }
    },
    {
      en: {
        q: 'Is getting a worked answer cheating?',
        a: 'Not inherently. A worked example can be excellent teaching when it models reasoning and fades toward independent practice. What matters is whether school policy permits the tool, whether the learner actually understands the reasoning, and whether submitted work genuinely represents the student’s own learning.'
      },
      es: {
        q: '¿Ver una respuesta resuelta es hacer trampa?',
        a: 'No necesariamente. Un ejemplo resuelto puede enseñar muy bien cuando muestra el razonamiento y reduce la ayuda poco a poco. Lo decisivo es si la política escolar permite la herramienta, si el estudiante comprende el proceso y si el trabajo entregado refleja su propio aprendizaje.'
      }
    },
    {
      en: {
        q: 'When should we stop using AI and seek a human educator or specialist?',
        a: 'Stop and consult a teacher, tutor, or specialist whenever frustration persists, the same misunderstanding repeats across two or three explanations, reading/writing/math gaps suggest a possible learning difference, emotional stress rises, or formal evaluation is needed. AI cannot diagnose learning disabilities.'
      },
      es: {
        q: '¿Cuándo debemos dejar la IA y acudir a un docente o especialista humano?',
        a: 'Detente y consulta a un maestro, tutor o especialista si persiste la frustración, la misma confusión se repite tras dos o tres explicaciones, aparecen señales de una posible dificultad de aprendizaje, sube el estrés emocional o se requiere evaluación formal. La IA no puede diagnosticar trastornos del aprendizaje.'
      }
    }
  ];

  const HUMAN_REASONS = {
    en: [
      'Persistent learning difficulty across multiple sessions',
      'Possible learning differences or special education expertise',
      'Formal diagnostic assessment (AI cannot diagnose)',
      'Emotional, anxiety, or frustration barriers',
      'Accountability, mentorship, and human relationship',
      'Exact alignment with a teacher’s local curriculum',
      'High-stakes exams, writing portfolios, or advanced specialty topics',
      'When the AI repeatedly fails to clear up a misconception',
      'Hands-on physical skills, lab safety, or speech/reading intervention'
    ],
    es: [
      'Dificultad persistente a lo largo de varias sesiones',
      'Posibles diferencias de aprendizaje o educación especial',
      'Evaluación diagnóstica formal (la IA no puede diagnosticar)',
      'Barreras emocionales, ansiedad o frustración',
      'Responsabilidad, mentoría y vínculo humano',
      'Alineación exacta con el currículo del docente',
      'Exámenes decisivos, portafolios o temas altamente especializados',
      'Cuando la IA falla repetidamente al aclarar una confusión',
      'Destrezas físicas prácticas, seguridad de laboratorio o intervención lectora'
    ]
  };

  const LEARNING_MODES = [
    {
      icon: '🧭',
      en: ['Personal Tutor', 'A learner who needs the AI to find the gap first.', 'Asks a few diagnostic questions, adjusts level, teaches, then checks.', '“I know how to multiply, but fractions lose me.”', 'Diagnose my understanding of [topic] with three short questions. Teach from the first real gap you find, then check if I can solve a new one independently.'],
      es: ['Tutor personal', 'Un estudiante que necesita que la IA encuentre primero el punto de dificultad.', 'Hace preguntas diagnósticas, ajusta el nivel, enseña y comprueba.', '«Sé multiplicar, pero las fracciones me confunden».', 'Diagnostica mi comprensión de [tema] con tres preguntas breves. Enseña desde la primera dificultad real que encuentres y luego comprueba si puedo resolver un problema nuevo solo.']
    },
    {
      icon: '🪜',
      en: ['Worked Example Coach', 'New or complex procedures.', 'Shows a complete model, narrates decisions, then fades help.', 'Model one equation; solve a sibling problem together; student tries the third.', 'Show one complete worked example of [topic]. Explain why every step is valid. Then do one with me and give me one to try completely independently.'],
      es: ['Guía de ejemplos resueltos', 'Procedimientos nuevos o complejos.', 'Muestra un modelo completo, explica sus decisiones y reduce la ayuda poco a poco.', 'Modela una ecuación; resolvemos otra juntos; intento una tercera solo.', 'Muestra un ejemplo completo de [tema]. Explica por qué funciona cada paso. Luego haz uno conmigo y dame otro para intentarlo de forma independiente.']
    },
    {
      icon: '❓',
      en: ['Socratic Coach', 'Surfacing reasoning without giving everything away.', 'Asks focused questions and offers progressively stronger hints.', '“What must remain equal on both sides?”', 'Help me solve [problem] using one question at a time. If I stall, give a stronger hint; demonstrate if questions stop helping.'],
      es: ['Guía socrática', 'Hacer visible el razonamiento sin darlo todo.', 'Hace preguntas enfocadas y ofrece pistas cada vez más directas.', '«¿Qué debe seguir siendo igual en ambos lados?»', 'Ayúdame a resolver [problema] con una pregunta a la vez. Si me atasco, da una pista más clara; muestra el proceso si las preguntas dejan de ayudar.']
    },
    {
      icon: '⚡',
      en: ['Quizmaster', 'Fast retrieval and test preparation.', 'Asks, checks immediately, and changes difficulty.', 'Missed ideas reappear after two other questions.', 'Quiz me on [topic], one question at a time. Explain errors clearly and revisit missed ideas later without announcing the hint.'],
      es: ['Maestro de preguntas', 'Repaso rápido y preparación para exámenes.', 'Pregunta, corrige de inmediato y ajusta la dificultad.', 'Los errores vuelven después de otras dos preguntas.', 'Hazme preguntas sobre [tema], una a la vez. Explica los errores con claridad y vuelve más tarde a las ideas que no dominé.']
    },
    {
      icon: '🗂️',
      en: ['Flashcard Coach', 'Vocabulary, facts, and formulas.', 'Creates a small deck, shuffles, and repeats misses with spacing.', 'Ten biology terms in both directions.', 'Make 10 concise flashcards from [material]. Quiz both directions and resurface misses after a delay.'],
      es: ['Guía de tarjetas', 'Vocabulario, datos y fórmulas.', 'Crea un grupo pequeño, mezcla el orden y repite lo que costó.', 'Diez términos de biología en ambos sentidos.', 'Crea 10 tarjetas breves con [material]. Pregunta en ambos sentidos y retoma las que falle después de una pausa.']
    },
    {
      icon: '🔁',
      en: ['Teach-It-Back', 'Checking whether understanding is real.', "Listens to the learner's explanation, locates gaps, and asks for repair.", 'Student explains photosynthesis to a curious eight-year-old.', 'Ask me to teach [concept] back in my own words. Identify one genuine strength and one gap or misconception, then let me revise my explanation.'],
      es: ['Explícalo tú', 'Comprobar si la comprensión es real.', 'Escucha la explicación, detecta vacíos y pide que se corrijan.', 'El estudiante explica la fotosíntesis a un niño curioso.', 'Pídeme que explique [concepto] con mis propias palabras. Identifica un acierto concreto y un vacío o error; luego déjame mejorar mi explicación.']
    },
    {
      icon: '🎲',
      en: ['Game Master', 'Energy, repetition, and reluctant practice.', 'Uses missions or riddles without hiding the learning.', 'A five-level fraction dungeon.', 'Turn 15 minutes of [skill] into a five-level challenge. Keep score honestly; explain every miss; no trick penalties.'],
      es: ['Director de juego', 'Energía, repetición y práctica que cuesta iniciar.', 'Usa misiones o acertijos sin ocultar el aprendizaje.', 'Una aventura de fracciones con cinco niveles.', 'Convierte 15 minutos de [destreza] en un reto de cinco niveles. Lleva el puntaje con honestidad, explica cada error y evita castigos engañosos.']
    },
    {
      icon: '📖',
      en: ['Reading Partner', 'Vocabulary, inference, themes, and comprehension.', 'Discusses a passage with evidence-based questions.', 'Find the line that changes your view of the narrator.', 'Discuss this passage with me. Mix literal, inference, and theme questions, and always ask what text evidence supports my answer.'],
      es: ['Compañero de lectura', 'Vocabulario, inferencias, temas y comprensión.', 'Conversa sobre un texto con preguntas basadas en evidencia.', 'Busca la línea que cambia tu opinión del narrador.', 'Conversa conmigo sobre este texto. Combina preguntas literales, de inferencia y de tema; pide siempre evidencia textual.']
    },
    {
      icon: '✍️',
      en: ['Writing Coach', 'Planning, revising, and learning craft.', 'Questions, critiques, and demonstrates small examples without ghostwriting.', 'Compare two possible thesis statements.', 'Coach my writing without rewriting it for me. Ask what I mean, flag the highest-impact revision, and show mini-examples on one sentence only.'],
      es: ['Guía de escritura', 'Planear, revisar y aprender el oficio de escribir.', 'Pregunta, critica y muestra ejemplos pequeños sin escribir todo por el estudiante.', 'Compara dos posibles tesis.', 'Guía mi escritura sin reescribirla por mí. Pregunta qué quiero decir, señala la revisión de mayor impacto y muestra ejemplos breves en una sola oración.']
    },
    {
      icon: '🛠️',
      en: ['Project Mentor', 'Long assignments and open-ended work.', 'Breaks work into stages, reviews decisions, and spots risks.', 'Plan, research, make, test, revise.', 'Help me break [project] into milestones. Ask planning questions, review evidence, and end each check-in with one next action I will do myself.'],
      es: ['Mentor de proyectos', 'Trabajos largos y abiertos.', 'Divide el proyecto en etapas, revisa decisiones y detecta riesgos.', 'Planear, investigar, crear, probar y revisar.', 'Divide [proyecto] en etapas. Haz preguntas de planificación, revisa la evidencia y termina cada sesión con una acción siguiente que haré yo.']
    }
  ];

  const VOICE_USES = {
    en: [
      'Oral quizzing', 'Mental math', 'Language conversation', 'Pronunciation practice',
      'Read-aloud discussion', 'Verbal reasoning', 'Socratic discussion', 'History / science roleplay',
      'Vocabulary practice', 'Teach-it-back', 'Study while walking or riding', 'Eyes on a physical project',
      'Bilingual concept discussion', 'Language-switching practice', 'Vocabulary bridge', 'Oral comprehension'
    ],
    es: [
      'Preguntas orales', 'Cálculo mental', 'Conversación en otro idioma', 'Práctica de pronunciación',
      'Lectura en voz alta y conversación', 'Razonamiento verbal', 'Conversación socrática', 'Juego de roles de historia o ciencias',
      'Práctica de vocabulario', 'Explícalo tú', 'Estudiar mientras caminan o viajan', 'Vista en un proyecto físico',
      'Conversación bilingüe sobre un concepto', 'Práctica de cambio de idioma', 'Puente de vocabulario', 'Comprensión oral'
    ]
  };

  const VOICE_SCRIPTS = {
    en: [
      ['Walk-and-quiz', 'We are going for a 10-minute walk. Quiz me aloud on [topic], one question at a time. Keep answers short enough for conversation and revisit anything I miss.'],
      ['Language practice', 'Have a beginner conversation with me in [language] about [topic]. Speak slowly, correct only the most important error each turn, and let me repeat the improved sentence.'],
      ['Teach it back', 'Ask me to explain [concept] aloud without notes. Listen for missing steps or misconceptions. Ask one follow-up at a time, then give a brief accuracy check.'],
      ['Hands-on coach', 'My eyes and hands are on [worksheet/model/project]. Guide me by voice. Ask what I observe before giving the next step, and pause after each instruction.'],
      ['Bilingual concept discussion', 'Explain [science/math concept] mainly in English. Clarify a confusing part briefly in Spanish, then return to English and check understanding.'],
      ['Language-switching practice', 'Let me explain [idea] in whichever language comes naturally. Then help me express the same idea in academic [English/Spanish].'],
      ['Vocabulary bridge', 'Practice the key academic vocabulary for [topic] in English and Spanish. Use each term in context; do not translate the whole lesson.'],
      ['Oral comprehension', 'Discuss a short passage in [language 1], then ask age-appropriate comprehension questions in [language 2].'],
      ['Pronunciation & conversation', 'Have an age-appropriate Spanish voice conversation about [topic]. Correct gently, one high-value pronunciation or grammar point at a time.']
    ],
    es: [
      ['Caminata con preguntas', 'Vamos a caminar 10 minutos. Hazme preguntas orales sobre [tema], una a la vez. Mantén las respuestas breves y retoma lo que no sepa.'],
      ['Práctica de idioma', 'Ten una conversación de nivel inicial conmigo en [idioma] sobre [tema]. Habla despacio, corrige solo el error más importante de cada turno y déjame repetir la frase mejorada.'],
      ['Explícalo tú', 'Pídeme que explique [concepto] en voz alta y sin apuntes. Escucha si faltan pasos o hay ideas equivocadas. Haz una pregunta de seguimiento a la vez y termina con una revisión breve.'],
      ['Guía práctica', 'Tengo la vista y las manos en [hoja/modelo/proyecto]. Guíame por voz. Pregunta qué observo antes del siguiente paso y haz una pausa después de cada instrucción.'],
      ['Conversación bilingüe sobre un concepto', 'Explica [concepto de ciencias/matemáticas] principalmente en inglés. Aclara brevemente en español la parte confusa, vuelve al inglés y comprueba la comprensión.'],
      ['Práctica de cambio de idioma', 'Déjame explicar [idea] en el idioma que me salga naturalmente. Luego ayúdame a expresar la misma idea en [inglés/español] académico.'],
      ['Puente de vocabulario', 'Practica el vocabulario académico clave de [tema] en inglés y español. Usa cada término en contexto sin traducir toda la lección.'],
      ['Comprensión oral', 'Conversa sobre un texto breve en [idioma 1] y luego haz preguntas de comprensión apropiadas para la edad en [idioma 2].'],
      ['Pronunciación y conversación', 'Ten una conversación por voz en español, apropiada para la edad, sobre [tema]. Corrige con suavidad un punto importante de pronunciación o gramática a la vez.']
    ]
  };

  const GLOSSARY = [
    { en: ['AI chatbot', 'A conversational program that responds to text, voice, images, or files.'], es: ['Chatbot de IA', 'Programa conversacional que responde a texto, voz, imágenes o archivos.'] },
    { en: ['Generative AI', 'AI that creates new text, code, images, or audio in response to instructions.'], es: ['IA generativa', 'IA que crea texto, código, imágenes o audio nuevos a partir de instrucciones.'] },
    { en: ['Large language model', 'A system trained on patterns in huge collections of text and data to predict and generate language.'], es: ['Modelo de lenguaje grande', 'Sistema entrenado con patrones de enormes colecciones de texto y datos para generar lenguaje.'] },
    { en: ['Prompt', 'What you tell the AI — including the learner context, goal, material, safety rules, and teaching method.'], es: ['Prompt', 'Lo que le indicas a la IA: contexto del estudiante, meta, material, reglas de seguridad y método de enseñanza.'] },
    { en: ['Context', 'The information currently available inside the conversation.'], es: ['Contexto', 'La información disponible en la conversación actual.'] },
    { en: ['Hallucination', 'A plausible-sounding answer that is invented, unsupported, or factually wrong.'], es: ['Alucinación', 'Respuesta que suena convincente pero es inventada, sin respaldo o incorrecta.'] },
    { en: ['Guided study modes (e.g., Study Mode)', 'Built-in interactive tutoring modes offered by some AI services; helpful guardrails, though they can still make mistakes and never replace human judgment.'], es: ['Modos de estudio guiado (p. ej., Study Mode)', 'Modos interactivos de tutoría integrados en algunos servicios de IA; son salvaguardas útiles, pero aún pueden equivocarse y nunca reemplazan el criterio humano.'] },
    { en: ['Cognitive offloading', 'Letting an external tool do the mental effort — helpful for reminders, harmful when it replaces the thinking required to learn.'], es: ['Delegación cognitiva', 'Dejar que una herramienta externa haga el esfuerzo mental: útil para recordatorios, perjudicial cuando reemplaza el pensamiento necesario para aprender.'] },
    { en: ['Independent verification', 'A short check done without AI assistance (new problem, own-words explanation, or later recall) to confirm real understanding.'], es: ['Verificación independiente', 'Comprobación breve realizada sin ayuda de la IA (problema nuevo, explicación propia o recuerdo posterior) para confirmar comprensión real.'] },
    { en: ['Session receipt', 'A short structured JSON summary produced at the end of a tutoring session — always treated as AI-reported and unverified until an adult confirms it.'], es: ['Recibo de sesión', 'Resumen breve y estructurado en JSON generado al final de una sesión — siempre tratado como reportado por IA y sin verificar hasta que un adulto lo confirme.'] },
    { en: ['Retrieval practice', 'Trying to pull knowledge from memory, then checking accuracy.'], es: ['Práctica de recuperación', 'Intentar recordar información desde la memoria y luego comprobar su exactitud.'] },
    { en: ['Spaced review', 'Revisiting learning across expanding intervals (such as 1, 3, 7, 14, and 30 days) to test and strengthen retention.'], es: ['Repaso espaciado', 'Volver a un aprendizaje en intervalos crecientes (como 1, 3, 7, 14 y 30 días) para comprobar y fortalecer la retención.'] },
    { en: ['Worked example', 'A complete, correct model with the reasoning and steps made visible.'], es: ['Ejemplo resuelto', 'Modelo completo y correcto que hace visibles los pasos y el razonamiento.'] },
    { en: ['Scaffolding & fading', 'Temporary support that gradually steps back as the learner gains independence.'], es: ['Andamiaje y desvanecimiento', 'Apoyo temporal que se retira gradualmente a medida que el estudiante gana independencia.'] },
    { en: ['Socratic method', 'Using purposeful questions to surface, test, and refine reasoning.'], es: ['Método socrático', 'Usar preguntas intencionales para hacer visible, comprobar y afinar el razonamiento.'] },
    { en: ['Metacognition', 'Thinking about how you plan, monitor, and improve your own learning.'], es: ['Metacognición', 'Pensar en cómo planeas, supervisas y mejoras tu propio aprendizaje.'] },
    { en: ['Formative assessment', 'A low-stakes check used to decide what to teach or revisit next.'], es: ['Evaluación formativa', 'Comprobación de bajo riesgo usada para decidir qué enseñar o repasar después.'] },
    { en: ['Feedback', 'Specific information about the gap between current work and the goal — and what to try next.'], es: ['Retroalimentación', 'Información específica sobre la distancia entre el trabajo actual y la meta, y qué intentar después.'] },
    { en: ['Teach-back', 'Explaining an idea in your own words so hidden gaps become visible.'], es: ['Explícalo tú', 'Explicar una idea con tus propias palabras para que los vacíos ocultos se vuelvan visibles.'] },
    { en: ['Adaptive learning', 'Adjusting difficulty, pace, or support based on learner responses.'], es: ['Aprendizaje adaptativo', 'Ajustar dificultad, ritmo o apoyo según las respuestas del estudiante.'] },
    { en: ['Learning modes', 'Ways of engaging — seeing a model, talking, practicing, quizzing, playing — that help in different moments.'], es: ['Modalidades de aprendizaje', 'Maneras de participar — ver un modelo, conversar, practicar, responder o jugar — útiles en distintos momentos.'] },
    { en: ['Multimodal', 'Using more than one form of input or output, such as text, voice, and images.'], es: ['Multimodal', 'Usar más de una forma de entrada o salida, como texto, voz e imágenes.'] },
    { en: ['Voice mode', 'A spoken conversation with an AI; exact capabilities and age rules vary by service.'], es: ['Modo de voz', 'Conversación hablada con una IA; sus capacidades y reglas de edad varían según el servicio.'] },
    { en: ['Bilingual learning', 'Using two languages strategically to support conceptual comprehension and academic vocabulary.'], es: ['Aprendizaje bilingüe', 'Usar dos idiomas estratégicamente para apoyar la comprensión conceptual y el vocabulario académico.'] },
    { en: ['Code-switching', 'Moving naturally between languages depending on context or need.'], es: ['Cambio de código', 'Pasar con naturalidad de un idioma a otro según el contexto o la necesidad.'] },
    { en: ['Academic language', 'The specialized vocabulary and sentence structures used in school subjects.'], es: ['Lenguaje académico', 'Vocabulario y estructuras especializadas que se usan en materias escolares.'] },
    { en: ['Translanguaging', 'Allowing a multilingual learner to draw on their full language repertoire to think, learn, and communicate.'], es: ['Translenguaje', 'Permitir que un estudiante multilingüe utilice todo su repertorio lingüístico para pensar, aprender y comunicarse.'] },
    {
      featured: true,
      en: ['Learning Styles (Myth Warning)', 'Learners genuinely have preferences and strengths, but strong evidence does NOT support sorting children into fixed "visual/auditory/kinesthetic" identities and matching all teaching to that label. Use modes as flexible tools, not permanent boxes.'],
      es: ['Estilos de aprendizaje (Advertencia de mito)', 'Las personas tienen preferencias y fortalezas reales, pero la evidencia sólida NO respalda clasificar a los niños en identidades fijas («visual/auditivo/kinestésico») para adaptar toda la enseñanza. Usa las modalidades como herramientas flexibles, no etiquetas permanentes.']
    }
  ];

  return {
    PROVIDERS,
    LEARNING_PRINCIPLES,
    RESEARCH_STUDIES,
    EXTRA_CITATIONS,
    POLICY_BETS,
    AGE_SUPERVISION,
    SAFETY_FAQ,
    HUMAN_REASONS,
    LEARNING_MODES,
    VOICE_USES,
    VOICE_SCRIPTS,
    GLOSSARY
  };
});
