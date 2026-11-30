/* AI Learning Playbook — Phase 4: Explore & Discover (Beyond School, Grandparent Mode, Labs & Projects) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AIP = root.AIP || {};
    root.AIP.EXPLORE = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ACTIVITIES = [
    // GRANDPARENT MODE (10, 20, 30 min — warm, jargon-free, zero tech assumptions)
    {
      id: 'gp-10-kitchen-story',
      category: 'grandparent',
      duration: 10,
      grades: ['K–2', 'Grades 3–5'],
      en: {
        title: 'Kitchen Table "How Does It Work?" (10 min)',
        subtitle: 'Warm conversation around one everyday object',
        steps: [
          'Pick one object on the table together (a toaster, banana, salt shaker, or spoon).',
          'Ask the child: "Before we check anything, what is your best guess about how this is made or works?"',
          'Listen with genuine curiosity. Share one memory from when you were their age.',
          'Optional: use the prompt below together to check your guesses and pick one follow-up wonder question.'
        ],
        prompt: 'An adult (grandparent or family mentor) is sitting with a [grade] child for a cozy 10-minute curiosity chat about [everyday object]. Address your short ideas to the adult so we can talk face-to-face without staring at the screen. Give 2 surprising true facts, 1 gentle question to ask the child, and 1 quick way to observe the object up close.'
      },
      es: {
        title: 'Charla de sobremesa «¿Cómo funciona?» (10 min)',
        subtitle: 'Conversación cálida alrededor de un objeto cotidiano',
        steps: [
          'Elijan juntos un objeto de la mesa (tostador, plátano, salero o cuchara).',
          'Pregunta al niño: «Antes de buscar nada, ¿cuál es tu mejor hipótesis sobre cómo funciona o de dónde viene?»',
          'Escucha con curiosidad genuina. Comparte un recuerdo breve de cuando tenías su edad.',
          'Opcional: usa el prompt de abajo para comprobar sus hipótesis y elegir una nueva pregunta.'
        ],
        prompt: 'Un adulto (abuelo o mentor familiar) está conversando 10 minutos con un niño de [grado] sobre [objeto cotidiano]. Dirige tus ideas breves al adulto para conversar cara a cara sin quedarnos pegados a la pantalla. Dame 2 datos sorprendentes y reales, 1 pregunta amable para hacerle al niño y 1 forma rápida de observar el objeto de cerca.'
      }
    },
    {
      id: 'gp-20-family-map',
      category: 'grandparent',
      duration: 20,
      grades: ['Grades 3–5', 'Grades 6–8'],
      en: {
        title: 'Family Story & Map Adventure (20 min)',
        subtitle: 'Connect family memories to geography, time, and everyday math',
        steps: [
          'Name a town, city, or region from your family history (or somewhere you would love to visit).',
          'Ask the child to guess how far away it is, how long travel took 40 years ago vs. today, and what the weather or food is like.',
          'Draw a quick sketch map together on paper and jot down 2 questions you both want to check.',
          'Optional: paste the prompt below to compare then vs. now and spark one follow-up story.'
        ],
        prompt: 'A grandparent and a [grade] grandchild have 20 minutes to explore [place/region] together through conversation. Keep everything warm, jargon-free, and addressed to the adult. Give 3 conversation prompts connecting geography, local food or nature, and how daily life changed over the past 50 years, plus one playful estimation question we can solve together on paper.'
      },
      es: {
        title: 'Aventura de mapas e historias familiares (20 min)',
        subtitle: 'Conecta recuerdos familiares con geografía, historia y estimaciones',
        steps: [
          'Nombra un pueblo, ciudad o región de la historia familiar (o un lugar que les gustaría conocer).',
          'Pide al niño estimar qué tan lejos está, cuánto tardaba el viaje hace 40 años vs. hoy y cómo es el clima o la comida.',
          'Dibujen un mapa sencillo en papel y anoten 2 preguntas que ambos quieran comprobar.',
          'Opcional: usa el prompt de abajo para comparar el ayer y el hoy.'
        ],
        prompt: 'Un abuelo y su nieto de [grado] tienen 20 minutos para explorar juntos [lugar/región] conversando. Mantén un tono cálido, sin jerga técnica y dirigido al adulto. Dame 3 disparadores de conversación que conecten geografía, comida o naturaleza y cómo cambió la vida en los últimos 50 años, más una pregunta divertida de estimación para resolver en papel.'
      }
    },
    {
      id: 'gp-30-cook-invent',
      category: 'grandparent',
      duration: 30,
      grades: ['K–2', 'Grades 3–5', 'Grades 6–8'],
      en: {
        title: 'Cook, Measure & Taste Lab (30 min)',
        subtitle: 'Fractions, ratios, and kitchen science — zero worksheets',
        steps: [
          'Pick a simple snack or recipe (pancakes, fruit salad, trail mix, or lemonade).',
          'Challenge the child to double or halve one ingredient before measuring.',
          'Ask what they predict will happen when ingredients mix, warm up, or cool down.',
          'Finish by having the child explain the trickiest measurement step in their own words.'
        ],
        prompt: 'A grandparent and a [grade] child are spending 30 minutes making [simple recipe] together. Suggest 3 natural, playful math or kitchen-science questions to weave into our cooking (such as scaling fractions, observing state changes, or comparing ratios) — addressed to the adult so our hands stay in the kitchen, not on a keyboard.'
      },
      es: {
        title: 'Laboratorio de cocina, medidas y sabor (30 min)',
        subtitle: 'Fracciones, proporciones y ciencia en la cocina — sin hojas de ejercicios',
        steps: [
          'Elijan una receta sencilla (panqueques, ensalada de fruta, limonada o mezcla de frutos secos).',
          'Reta al niño a duplicar o reducir a la mitad un ingrediente antes de medirlo.',
          'Pregunta qué predice que pasará al mezclar, calentar o enfriar los ingredientes.',
          'Al final, pídele explicar con sus palabras el paso de medición más interesante.'
        ],
        prompt: 'Un abuelo y un niño de [grado] pasarán 30 minutos preparando [receta sencilla]. Sugiere 3 preguntas naturales y divertidas de matemáticas o ciencia culinaria para incluir mientras cocinamos (como ajustar fracciones, observar cambios físicos o comparar proporciones), dirigidas al adulto para mantener las manos en la cocina y no en el teclado.'
      }
    },

    // CURIOSITY LAB
    {
      id: 'curiosity-wonder-loop',
      category: 'curiosity',
      duration: 15,
      grades: ['K–2', 'Grades 3–5', 'Grades 6–8', 'Grades 9–12'],
      en: {
        title: 'The Prediction → Evidence → New Question Loop',
        subtitle: 'Turn any "why does…?" question into real inquiry',
        steps: [
          'Write down the child’s raw curiosity question first.',
          'Ask the child for TWO possible guesses before opening the AI.',
          'Use the AI to test those guesses with evidence — and ask what could disprove them.',
          'End by letting the child state their own conclusion and one new mystery.'
        ],
        prompt: 'My [grade] learner is genuinely curious about: [question]. Do NOT dump a textbook answer right away. First ask for their prediction and why they think so. Then share one clear explanation with concrete evidence, point out what scientists still debate or what could test it at home, and invite the learner to form their own conclusion and one follow-up question.'
      },
      es: {
        title: 'Ciclo Predicción → Evidencia → Nueva Pregunta',
        subtitle: 'Convierte cualquier «¿por qué…?» en investigación real',
        steps: [
          'Anota primero la pregunta tal como nació de la curiosidad del niño.',
          'Pídele DOS hipótesis posibles antes de consultar a la IA.',
          'Usa la IA para contrastar esas hipótesis con evidencia y preguntar qué las refutaría.',
          'Termina dejando que formule su propia conclusión y un nuevo misterio.'
        ],
        prompt: 'Mi estudiante de [grado] tiene curiosidad genuina por: [pregunta]. NO des de golpe una respuesta de enciclopedia. Primero pide su predicción y sus razones. Luego ofrece una explicación clara con evidencia concreta, señala qué sigue en debate o cómo observarlo en casa, e invítalo a sacar su propia conclusión y una pregunta nueva.'
      }
    },
    {
      id: 'curiosity-what-if',
      category: 'curiosity',
      duration: 20,
      grades: ['Grades 3–5', 'Grades 6–8', 'Grades 9–12'],
      en: {
        title: '"What If" Thought Experiment Studio',
        subtitle: 'Explore chain reactions in physics, biology, or history',
        steps: [
          'Pick a bold "What if?" (e.g., "What if Earth had no Moon?" or "What if cities had no cars?").',
          'Predict 3 ripple effects before consulting AI.',
          'Compare predictions against science or history and separate solid facts from speculation.'
        ],
        prompt: 'Run a 20-minute "What if?" thought experiment for a [grade] learner on: [What-if question]. Ask for the learner’s predictions first, explore first-order and second-order consequences together, clearly label what is established science/history versus speculation, and finish by asking the learner to defend their most surprising conclusion.'
      },
      es: {
        title: 'Estudio de experimentos mentales «¿Qué pasaría si…?»',
        subtitle: 'Explora efectos en cadena en física, biología o historia',
        steps: [
          'Elijan un «¿Qué pasaría si…?» (p. ej., «¿Qué pasaría si la Tierra no tuviera Luna?»).',
          'Predigan 3 consecuencias antes de consultar a la IA.',
          'Comparen sus predicciones con ciencia o historia separando hechos sólidos de especulación.'
        ],
        prompt: 'Dirige un experimento mental de 20 minutos para un estudiante de [grado] sobre: [pregunta ¿qué pasaría si…?]. Pide primero sus predicciones, exploren efectos directos e indirectos, etiqueta con claridad qué es ciencia/historia comprobada y qué es especulación, y cierra pidiendo que defienda su conclusión más sorprendente.'
      }
    },

    // CRITICAL THINKING LAB
    {
      id: 'critical-claim-detective',
      category: 'critical',
      duration: 15,
      grades: ['Grades 3–5', 'Grades 6–8', 'Grades 9–12'],
      en: {
        title: 'Claim, Evidence, or Opinion? Detective',
        subtitle: 'Spot hidden assumptions and persuasive tricks',
        steps: [
          'Bring a headline, ad, social post, or AI paragraph.',
          'Sort statements into verifiable facts, opinions, and missing evidence.',
          'Ask: "What alternative explanation could fit the same facts?"'
        ],
        prompt: 'Act as a critical-thinking coach for a [grade] learner. Give us 3 short age-appropriate claims about [topic]: one well-supported, one opinion dressed up as fact, and one misleading correlation or half-truth. Do not reveal which is which! Guide the learner to distinguish evidence from opinion, spot uncertainty, and suggest an alternative explanation.'
      },
      es: {
        title: 'Detective: ¿Afirmación, evidencia u opinión?',
        subtitle: 'Detecta supuestos ocultos y trucos persuasivos',
        steps: [
          'Traigan un titular, anuncio, publicación o párrafo de IA.',
          'Clasifiquen cada frase en dato verificable, opinión o evidencia faltante.',
          'Pregunten: «¿Qué otra explicación podría encajar con los mismos hechos?»'
        ],
        prompt: 'Actúa como guía de pensamiento crítico para un estudiante de [grado]. Danos 3 afirmaciones breves apropiadas para su edad sobre [tema]: una bien respaldada, una opinión disfrazada de hecho y una correlación engañosa o verdad a medias. ¡No reveles cuál es cuál! Ayuda al estudiante a separar evidencia de opinión, detectar incertidumbre y proponer explicaciones alternativas.'
      }
    },
    {
      id: 'critical-spot-ai-mistake',
      category: 'critical',
      duration: 15,
      grades: ['Grades 6–8', 'Grades 9–12'],
      en: {
        title: 'Red-Team an AI Answer',
        subtitle: 'Never treat a confident tone as proof',
        steps: [
          'Ask the AI to generate a short explanation with one subtle flaw or overstatement.',
          'Have the learner interrogate the reasoning and identify what must be checked outside the chat.',
          'Verify one key claim together using a library book, textbook, or primary website.'
        ],
        prompt: 'Create a realistic, confident-sounding 2-paragraph explanation about [topic] for a [grade] student that intentionally includes ONE subtle factual error or logical leap. Do NOT mark where it is. Challenge the learner to question your reasoning, spot the weak link, and propose how to verify it independently.'
      },
      es: {
        title: 'Pon a prueba una respuesta de la IA',
        subtitle: 'Nunca confundas un tono seguro con una prueba',
        steps: [
          'Pide a la IA una explicación breve con un error sutil o exageración.',
          'El estudiante cuestiona el razonamiento e identifica qué debe verificarse fuera del chat.',
          'Verifiquen juntos un dato clave usando libro de texto, biblioteca o fuente primaria.'
        ],
        prompt: 'Crea una explicación realista y con tono seguro de 2 párrafos sobre [tema] para un estudiante de [grado] que incluya intencionalmente UN error factual sutil o un salto lógico. NO indiques dónde está. Reta al estudiante a cuestionar tu razonamiento, localizar el punto débil y proponer cómo verificarlo de forma independiente.'
      }
    },

    // REAL-WORLD LEARNING
    {
      id: 'rw-budget-planner',
      category: 'realworld',
      duration: 20,
      grades: ['Grades 3–5', 'Grades 6–8', 'Grades 9–12'],
      en: {
        title: 'Family Meal or Trip Budget Challenge',
        subtitle: 'Real budgeting, unit pricing, and trade-offs',
        steps: [
          'Set a real constraint (e.g., $25 family taco night or a weekend day-trip plan).',
          'Compare unit prices, taxes, and trade-offs on paper first.',
          'Use AI as a budget reviewer to spot forgotten costs or compare two plans.'
        ],
        prompt: 'Coach a [grade] learner through planning a realistic [meal / outing / small project] within a budget of [$ amount]. Ask the learner to estimate costs and unit prices first before you calculate anything. Highlight trade-offs, hidden costs (like tax or leftovers), and finish by asking the learner to defend their final choices.'
      },
      es: {
        title: 'Reto de presupuesto familiar (comida o paseo)',
        subtitle: 'Presupuesto real, precio por unidad y decisiones',
        steps: [
          'Fijen un límite real (p. ej., cena familiar de $25 o presupuesto de excursión).',
          'Comparen precios unitarios, impuestos y alternativas primero en papel.',
          'Usen la IA como revisora para detectar gastos olvidados o comparar dos planes.'
        ],
        prompt: 'Guía a un estudiante de [grado] para planear un(a) [comida / salida / pequeño proyecto] realista con presupuesto de [$ monto]. Pídele estimar costos y precios unitarios antes de calcular nada. Señala alternativas y costos ocultos (como impuestos o sobrantes) y cierra pidiendo que defienda su decisión final.'
      }
    },
    {
      id: 'rw-garden-nature',
      category: 'realworld',
      duration: 20,
      grades: ['K–2', 'Grades 3–5', 'Grades 6–8'],
      en: {
        title: 'Backyard Nature & Garden Field Journal',
        subtitle: 'Observation, ecology, weather, and measurement outdoors',
        steps: [
          'Spend 10 minutes outside sketching or noting 3 things you see (plants, insects, clouds, soil).',
          'Measure one detail (leaf length, shade angle, rain depth, or sprout height over days).',
          'Ask AI to help form hypotheses — then verify against a field guide.'
        ],
        prompt: 'A [grade] learner just observed [describe plant/insect/garden/weather observation] outdoors. Act as a field naturalist: ask 2 careful observation questions first, suggest what clues help identify or understand it (clearly flagging uncertainty without a clear local guide), and propose one safe 5-minute experiment we can measure outdoors over the next week.'
      },
      es: {
        title: 'Cuaderno de campo de jardín y naturaleza',
        subtitle: 'Observación, ecología, clima y medición al aire libre',
        steps: [
          'Pasen 10 minutos afuera dibujando o anotando 3 observaciones (plantas, insectos, nubes, tierra).',
          'Midan un detalle (largo de una hoja, sombra, lluvia o altura de un brote).',
          'Usen la IA para formular hipótesis y contrasten con una guía de campo.'
        ],
        prompt: 'Un estudiante de [grado] acaba de observar [describe planta/insecto/jardín/clima] al aire libre. Actúa como naturalista de campo: haz primero 2 preguntas de observación detallada, explica qué pistas ayudan a comprenderlo (indicando incertidumbre sin una guía local) y propón un experimento seguro de 5 minutos para medir afuera durante la semana.'
      }
    },
    {
      id: 'rw-everyday-engineering',
      category: 'realworld',
      duration: 25,
      grades: ['K–2', 'Grades 3–5', 'Grades 6–8', 'Grades 9–12'],
      en: {
        title: 'Everyday Engineering & Repair Workshop',
        subtitle: 'Design, test, fail safely, and iterate with household materials',
        steps: [
          'Pick a practical problem (build a paper bridge holding coins, cool a drink faster, or organize a messy shelf).',
          'Sketch version 1 and predict where it might fail.',
          'Build, test, measure, and improve version 2.'
        ],
        prompt: 'Guide a [grade] learner through an everyday engineering challenge: [e.g., paper bridge / solar oven / organizing a desk] using only household items. Ask them to sketch and predict a failure point before building. After they test version 1, ask what actually happened and help them change ONE variable at a time for version 2.'
      },
      es: {
        title: 'Taller de ingeniería cotidiana y diseño',
        subtitle: 'Diseñar, probar, fallar con seguridad y mejorar con materiales de casa',
        steps: [
          'Elijan un reto práctico (puente de papel que sostenga monedas, enfriar una bebida más rápido u organizar un estante).',
          'Dibujen la versión 1 y predigan dónde podría fallar.',
          'Construyan, prueben, midan y mejoren la versión 2.'
        ],
        prompt: 'Guía a un estudiante de [grado] en un reto de ingeniería cotidiana: [p. ej., puente de papel / horno solar / organizar escritorio] solo con objetos de casa. Pídele dibujar y predecir un punto de falla antes de construir. Tras probar la versión 1, pregunta qué ocurrió y ayúdalo a cambiar UNA variable a la vez para la versión 2.'
      }
    },

    // PROJECT-BASED LEARNING (multi-session — links directly into Learning Passport!)
    {
      id: 'proj-mini-museum',
      category: 'projects',
      duration: 30,
      grades: ['Grades 3–5', 'Grades 6–8', 'Grades 9–12'],
      isProject: true,
      en: {
        title: 'Multi-Session Family Mini-Exhibition / Podcast',
        subtitle: '5 stages: Plan → Research → Create/Test → Reflect → Independent Demo',
        steps: [
          'Session 1 (Plan): Pick a topic the learner loves and define 3 key questions.',
          'Session 2 (Research): Gather facts from 2+ non-AI sources and fact-check notes.',
          'Session 3 (Create): Build a 3-card exhibit, poster, or 3-minute spoken podcast.',
          'Session 4 (Reflect & Demo): Present to family without reading a script and answer questions.'
        ],
        prompt: 'Serve as a multi-session project mentor for a [grade] learner building a mini-exhibition or 3-minute audio presentation about [topic]. We are currently on stage: [Plan / Research / Create / Reflect / Independent Demo]. Never write the final content for the learner. Ask clarifying questions, help set one 20-minute milestone for today, insist on outside source verification, and end with a concrete action the learner does offline.'
      },
      es: {
        title: 'Miniexposición o pódcast familiar (varias sesiones)',
        subtitle: '5 etapas: Planear → Investigar → Crear/Probar → Reflexionar → Demo independiente',
        steps: [
          'Sesión 1 (Planear): Elegir un tema apasionante y definir 3 preguntas clave.',
          'Sesión 2 (Investigar): Reunir datos de al menos 2 fuentes fuera de la IA y verificar notas.',
          'Sesión 3 (Crear): Armar 3 tarjetas de exhibición, póster o pódcast hablado de 3 minutos.',
          'Sesión 4 (Reflexionar y demostrar): Presentar a la familia sin leer guion y responder preguntas.'
        ],
        prompt: 'Actúa como mentor de un proyecto de varias sesiones para un estudiante de [grado] que crea una miniexposición o audio de 3 minutos sobre [tema]. Estamos en la etapa: [Planear / Investigar / Crear / Reflexionar / Demostración]. Nunca redactes el producto final por él. Haz preguntas clave, ayuda a definir un hito de 20 minutos para hoy, exige verificación en fuentes externas y cierra con una acción concreta fuera de pantalla.'
      }
    },

    // AI LITERACY
    {
      id: 'ailit-hallucination-lab',
      category: 'ailiteracy',
      duration: 15,
      grades: ['Grades 3–5', 'Grades 6–8', 'Grades 9–12'],
      en: {
        title: 'How AI Works — And Why It Invents Things',
        subtitle: 'Build healthy skepticism and intellectual agency',
        steps: [
          'Explore why language models predict likely words instead of "knowing" truth like a database.',
          'Practice asking sharp follow-up questions: "What are you guessing here? What primary source confirms this?"',
          'Discuss 3 situations where AI is the WRONG tool (private secrets, medical/emotional crises, graded work where forbidden).'
        ],
        prompt: 'Teach a [grade] learner an honest, age-appropriate 15-minute AI literacy lesson on: why AI chatbots sound confident even when hallucinating, how bias and uncertainty enter answers, how to challenge an AI’s reasoning, and when NOT to use AI at all. Keep it interactive with 3 short scenarios where the learner decides whether AI is appropriate and how to keep their own intellectual agency.'
      },
      es: {
        title: 'Cómo funciona la IA — y por qué inventa datos',
        subtitle: 'Cultiva escepticismo saludable y autonomía intelectual',
        steps: [
          'Explora por qué los modelos predicen palabras probables en lugar de «saber» la verdad como una enciclopedia.',
          'Practica preguntas críticas: «¿Qué estás adivinando aquí? ¿Qué fuente primaria lo confirma?»',
          'Conversen sobre 3 situaciones donde la IA es la herramienta EQUIVOCADA (datos privados, crisis médicas/emocionales, tareas donde está prohibida).'
        ],
        prompt: 'Imparte a un estudiante de [grado] una lección honesta de 15 minutos sobre alfabetización en IA: por qué los chatbots suenan seguros incluso al alucinar, cómo aparecen sesgos e incertidumbre, cómo cuestionar el razonamiento de la IA y cuándo NO usar IA. Hazlo interactivo con 3 escenarios breves donde el estudiante decida si conviene usar IA y cómo mantener su propia agencia intelectual.'
      }
    },

    // SUMMER & ENRICHMENT
    {
      id: 'enrich-summer-quest',
      category: 'enrichment',
      duration: 20,
      grades: ['K–2', 'Grades 3–5', 'Grades 6–8', 'Grades 9–12'],
      isProject: true,
      en: {
        title: 'Low-Pressure Summer Curiosity Passport (4-Week Track)',
        subtitle: 'Playful, flexible enrichment that never feels like summer school',
        steps: [
          'Pick a fun theme for the month (Space Explorers, Kitchen Chemists, Local History, Backyard Biologists, or Story Architects).',
          'Do 2 short 20-minute explorations per week — mixing outdoor observation, library books, and optional AI inquiry.',
          'End each week with a 2-minute show-and-tell at dinner (counts as an Independent Verification!).'
        ],
        prompt: 'Design a joyful, low-pressure 4-week summer enrichment mini-plan for a [grade] learner interested in [theme/interest]. Make it feel nothing like worksheets or summer school: 2 short (20-minute) hands-on or conversational quests per week, mixing real-world exploration, creative making, and optional AI questions, ending each week with a quick family show-and-tell.'
      },
      es: {
        title: 'Pasaporte de Curiosidad de Verano (Plan de 4 semanas)',
        subtitle: 'Enriquecimiento alegre y flexible que no parece escuela de verano',
        steps: [
          'Elijan un tema divertido para el mes (Exploradores espaciales, Química en la cocina, Historia local, Biólogos de patio o Creadores de cuentos).',
          'Hagan 2 exploraciones breves de 20 minutos por semana mezclando salidas, libros y preguntas opcionales con IA.',
          'Cierren cada semana contando lo descubierto en la cena (¡sirve como Verificación Independiente!).'
        ],
        prompt: 'Diseña un miniplan de enriquecimiento de verano de 4 semanas, alegre y sin presión, para un estudiante de [grado] interesado en [tema/interés]. Que no se parezca nada a hojas de ejercicios ni escuela de verano: 2 misiones prácticas o conversacionales de 20 minutos por semana mezclando exploración real, creación y preguntas opcionales con IA, cerrando cada semana con una breve muestra familiar.'
      }
    }
  ];

  function filterActivities(category, gpDuration) {
    return ACTIVITIES.filter(a => {
      if (category && category !== 'all' && a.category !== category) return false;
      if (category === 'grandparent' && gpDuration && a.duration !== Number(gpDuration)) return false;
      return true;
    });
  }

  return {
    ACTIVITIES,
    filterActivities
  };
});
