// Generated from verified Travessia reference tree. Neutral authored data only.
 // No Travessia package, renderer, controller or asset is imported at runtime.
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.values(value).forEach(freeze);Object.freeze(value);}
 return value;
};
export const REFERENCE_SOURCE=freeze({
  "repository": "https://github.com/pytsx/Travessia",
  "commit": "f23870a9f83d2107ed4bb6ed3014bb8753ae3375",
  "tree": "93ac049d7f614efd02f914067018a72319b0cbe2"
});
export const REFERENCE_SHA="f23870a9f83d2107ed4bb6ed3014bb8753ae3375";
export const REFERENCE_VERSION=1;
export const REFERENCE_SEEDS=freeze([
  234890,
  234891,
  234892,
  234893,
  234894,
  234895,
  234896,
  234897
]);
export const REFERENCE_MAP=freeze({
  "limit": 56,
  "extent": 72,
  "resolution": 192,
  "start": {
    "x": 0,
    "z": 43
  },
  "exit": {
    "x": 0,
    "z": -43
  },
  "sampleSeed": 234890,
  "alternativeSeed": 234891,
  "physics": {
    "resolution": 288,
    "extent": 72,
    "bounds": {
      "x": 56,
      "z": 56
    },
    "maxStep": 0.42,
    "acceleration": 16,
    "jumpSpeed": 5.9,
    "splitSupport": true
  }
});
export const REFERENCE_REGIONS=freeze([
  {
    "name": "Selva Escura",
    "cantica": "Inferno",
    "verse": "I – II",
    "sky": 0,
    "guide": 0,
    "scene": [
      "v0",
      "v1"
    ],
    "lore": "Uma loba, um leão e uma onça fecham a subida. O poeta enviado por Beatriz conhece outra via.",
    "threats": [
      "onça",
      "leão",
      "loba"
    ],
    "objective": "Acenda os três faróis",
    "boss": "Fome da Loba",
    "spawns": [
      [
        "onça",
        -2,
        4
      ],
      [
        "leão",
        5,
        -4
      ],
      [
        "loba",
        -4,
        -11
      ],
      [
        "Fome da Loba",
        0,
        -15
      ]
    ],
    "action": "Acender o farol",
    "items": [
      [
        -3,
        12
      ],
      [
        4,
        1
      ],
      [
        -3,
        -11
      ]
    ],
    "exit": "Descer ao Aqueronte"
  },
  {
    "name": "Aqueronte",
    "cantica": "Inferno",
    "verse": "III",
    "sky": 1,
    "guide": 0,
    "scene": [
      "v2",
      "v3"
    ],
    "stranger": [
      2,
      0,
      -13
    ],
    "lore": "Dois passageiros atenderam pelo seu nome. Caronte se recusa a levar um vivo antes de saber quem respondeu primeiro.",
    "threats": [
      "guarda",
      "arauto"
    ],
    "objective": "Resgate as três almas",
    "items": [
      [
        -6,
        8
      ],
      [
        7,
        0
      ],
      [
        -4,
        -9
      ]
    ],
    "action": "Romper o lacre",
    "talk": 2,
    "boss": "Remo de Caronte",
    "spawns": [
      [
        "guarda",
        -4,
        4
      ],
      [
        "arauto",
        5,
        -5
      ],
      [
        "guarda",
        -6,
        -11
      ],
      [
        "Remo de Caronte",
        0,
        -15
      ]
    ],
    "exit": "Embarcar com Caronte"
  },
  {
    "name": "O vendaval",
    "cantica": "Inferno",
    "verse": "V",
    "sky": 1,
    "guide": 0,
    "scene": [
      "v4",
      "v5"
    ],
    "stranger": [
      3,
      0,
      -12
    ],
    "lore": "Um livro, duas pessoas que liam juntas. A tempestade arrasta as palavras que Francesca ainda tenta dizer.",
    "threats": [
      "arauto",
      "loba",
      "guarda"
    ],
    "objective": "Reúna as páginas no vento",
    "items": [
      [
        8,
        8
      ],
      [
        -10,
        2
      ],
      [
        6,
        -7
      ]
    ],
    "action": "Recolher a página",
    "talk": 3,
    "boss": "Minos",
    "spawns": [
      [
        "arauto",
        0,
        0
      ],
      [
        "guarda",
        10,
        2
      ],
      [
        "arauto",
        -6,
        -8
      ],
      [
        "loba",
        -8,
        8
      ],
      [
        "Minos",
        0,
        -15
      ]
    ],
    "exit": "Descer ao lago gelado"
  },
  {
    "name": "Cócito",
    "cantica": "Inferno",
    "verse": "XXXI – XXXIV",
    "sky": 0,
    "guide": 0,
    "scene": [
      "v6",
      "v7"
    ],
    "lore": "As asas do prisioneiro congelam o lago. O carcereiro traz no elmo o som da sua própria voz.",
    "threats": [
      "guarda",
      "arauto"
    ],
    "boss": "Carcereiro",
    "objective": "Quebre as três correntes",
    "action": "Quebrar a corrente",
    "items": [
      [
        4,
        11
      ],
      [
        -5,
        -2
      ],
      [
        3,
        -12
      ]
    ],
    "spawns": [
      [
        "Carcereiro",
        0,
        -6
      ],
      [
        "guarda",
        -7,
        4
      ],
      [
        "guarda",
        7,
        4
      ]
    ],
    "exit": "Atravessar o centro da Terra"
  },
  {
    "name": "As sete marcas",
    "cantica": "Purgatório",
    "verse": "IX – XXVII",
    "sky": 2,
    "guide": 0,
    "scene": [
      "v8",
      "v9"
    ],
    "lore": "Virgílio viu de novo as estrelas. O caminho pesa sete vezes sobre a sua testa. A cada marca, escolha o que deixar para trás.",
    "threats": [
      "guarda",
      "loba",
      "arauto"
    ],
    "ordered": true,
    "objective": "Apague as sete marcas",
    "items": [
      [
        -3,
        13
      ],
      [
        6,
        9
      ],
      [
        9,
        4
      ],
      [
        0,
        0
      ],
      [
        -8,
        -4
      ],
      [
        -4,
        -9
      ],
      [
        4,
        -13
      ]
    ],
    "action": "Apagar a marca",
    "boss": "Peso da Soberba",
    "spawns": [
      [
        "guarda",
        4,
        3
      ],
      [
        "arauto",
        -5,
        -8
      ],
      [
        "guarda",
        6,
        -13
      ],
      [
        "Peso da Soberba",
        0,
        -15
      ]
    ],
    "exit": "Despedir-se de Virgílio"
  },
  {
    "name": "Jardim do Éden",
    "cantica": "Purgatório",
    "verse": "XXVIII – XXXIII",
    "sky": 2,
    "guide": 1,
    "scene": [
      "b0",
      "b1"
    ],
    "lore": "Virgílio se foi. No jardim, duas fontes nascem da mesma água. O Lete apaga a memória da falta. O Eunoé recorda o bem.",
    "threats": [
      "loba",
      "onça"
    ],
    "ordered": true,
    "prompts": [
      "Beba do Lete",
      "Beba do Eunoé"
    ],
    "objective": "Beba do Lete",
    "items": [
      [
        -9,
        4
      ],
      [
        9,
        -7
      ]
    ],
    "action": "Beber da fonte",
    "talk": 1,
    "boss": "Dragão do Lete",
    "spawns": [
      [
        "Dragão do Lete",
        0,
        -15
      ]
    ],
    "exit": "Subir com Beatriz"
  },
  {
    "name": "As esferas",
    "cantica": "Paraíso",
    "verse": "I – XXIX",
    "sky": 3,
    "guide": 1,
    "scene": [
      "b2",
      "b3"
    ],
    "lore": "Nas órbitas de luz, o Eco aprendeu a erguer a sua espada. Enfrente o hábito que o devolve a ele.",
    "threats": [
      "arauto",
      "guarda"
    ],
    "boss": "Eco",
    "objective": "Restaure as quatro vozes",
    "action": "Sintonizar a esfera",
    "items": [
      [
        -4,
        12
      ],
      [
        4,
        4
      ],
      [
        -5,
        -4
      ],
      [
        3,
        -12
      ]
    ],
    "spawns": [
      [
        "Eco",
        0,
        -6
      ],
      [
        "arauto",
        -9,
        -4
      ],
      [
        "arauto",
        9,
        -4
      ]
    ],
    "exit": "Entrar na rosa"
  },
  {
    "name": "Empíreo",
    "cantica": "Paraíso",
    "verse": "XXX – XXXIII",
    "sky": 3,
    "guide": 4,
    "scene": [
      "b4",
      "b5"
    ],
    "lore": "Bernardo espera ao pé da rosa branca. Entre três círculos de luz, um rosto enfim responde pelo seu nome.",
    "threats": [
      "guarda",
      "arauto"
    ],
    "objective": "Contemple os três círculos",
    "items": [
      [
        -6,
        5
      ],
      [
        6,
        1
      ],
      [
        0,
        -9
      ]
    ],
    "action": "Contemplar a luz",
    "talk": 4,
    "boss": "Véu do Indizível",
    "spawns": [
      [
        "Véu do Indizível",
        0,
        -15
      ]
    ],
    "exit": "Voltar às estrelas"
  }
]);
export const REFERENCE_STARS=freeze([
  [
    10,
    -6,
    "O primeiro passo",
    "A leste, entre as árvores, procure a luz que não vem das tochas."
  ],
  [
    -6,
    -5,
    "A moeda",
    "Na margem oeste, as brasas escondem uma estrela."
  ],
  [
    -12,
    8,
    "O livro",
    "Vá para oeste antes que o vento leve a primeira folha."
  ],
  [
    -6,
    0,
    "O degelo",
    "O gelo azul guarda uma luz à esquerda do centro do lago."
  ],
  [
    -7,
    6,
    "A pedra",
    "A oeste da segunda marca, ouça o silêncio da montanha."
  ],
  [
    11,
    8,
    "A lembrança",
    "Procure a clareira a leste, antes das duas fontes."
  ],
  [
    -11,
    -8,
    "O espelho",
    "Passe pelo arauto do oeste e olhe para a última arcada."
  ],
  [
    13,
    2,
    "O regresso",
    "Uma estrela repousa entre as colunas do leste."
  ]
]);
export const REFERENCE_NAMES=freeze([
  "Virgílio",
  "Beatriz",
  "Caronte",
  "Francesca",
  "Bernardo",
  "O Eco",
  "Alma do rio"
]);
export const REFERENCE_MARKS=freeze([
  "Orgulho",
  "Inveja",
  "Ira",
  "Preguiça",
  "Avareza",
  "Gula",
  "Luxúria"
]);
export const REFERENCE_GIFTS=freeze({
  "fire": {
    "name": "Brasa",
    "key": "2",
    "alt": "Meteoro · explosão de brasas",
    "color": "#ff904a",
    "desc": "Dispare uma chama. Contra gelo, causa ruptura.",
    "ranks": [
      {
        "cost": 12,
        "cooldown": 0.4,
        "damage": 36,
        "tip": "36 de dano por disparo"
      },
      {
        "cost": 10,
        "cooldown": 0.35,
        "damage": 45,
        "tip": "45 de dano e disparos mais rápidos"
      },
      {
        "cost": 9,
        "cooldown": 0.31,
        "damage": 52,
        "tip": "52 de dano e explosão ao atingir"
      }
    ]
  },
  "ice": {
    "name": "Geada",
    "key": "3",
    "alt": "Nevasca · congela uma área maior",
    "color": "#8de4ff",
    "desc": "Congele os inimigos em volta. Interrompe ataques.",
    "ranks": [
      {
        "cost": 29,
        "cooldown": 4,
        "radius": 7,
        "damage": 34,
        "tip": "Raio de 7 m"
      },
      {
        "cost": 26,
        "cooldown": 3.6,
        "radius": 8,
        "damage": 38,
        "tip": "Raio de 8 m e custo menor"
      },
      {
        "cost": 23,
        "cooldown": 3,
        "radius": 9,
        "damage": 42,
        "tip": "Raio de 9 m e paralisação prolongada"
      }
    ]
  },
  "pull": {
    "name": "Laço",
    "key": "4",
    "alt": "Vórtice · puxa o grupo",
    "color": "#7bf2ce",
    "desc": "Puxe o alvo para a espada. Chefes resistem ao puxão.",
    "ranks": [
      {
        "cost": 16,
        "cooldown": 2.1,
        "range": 16,
        "damage": 16,
        "tip": "Puxe a até 16 m"
      },
      {
        "cost": 14,
        "cooldown": 1.7,
        "range": 20,
        "damage": 22,
        "tip": "Alcance de 20 m"
      },
      {
        "cost": 12,
        "cooldown": 1.4,
        "range": 24,
        "damage": 28,
        "tip": "Alcance de 24 m e golpe duplo de espada"
      }
    ]
  },
  "heal": {
    "name": "Alento",
    "key": "5",
    "alt": "Renascença · cura e queima inimigos próximos",
    "color": "#ffda86",
    "desc": "Recupere vida sem interromper a caminhada.",
    "ranks": [
      {
        "cost": 36,
        "cooldown": 8,
        "hp": 42,
        "tip": "Recupere 42 de vida"
      },
      {
        "cost": 32,
        "cooldown": 7,
        "hp": 55,
        "tip": "Recupere 55 de vida"
      },
      {
        "cost": 28,
        "cooldown": 6,
        "hp": 70,
        "tip": "Recupere 70 de vida e toda a energia"
      }
    ]
  },
  "ward": {
    "name": "Véu",
    "key": "6",
    "alt": "Espelho · devolve disparos e repele sombras",
    "color": "#c9acff",
    "desc": "Absorva disparos de qualquer direção e atenue rupturas.",
    "ranks": [
      {
        "cost": 32,
        "cooldown": 10,
        "seconds": 3,
        "tip": "Proteção por 3 s"
      },
      {
        "cost": 28,
        "cooldown": 9,
        "seconds": 4,
        "tip": "Proteção por 4 s"
      },
      {
        "cost": 25,
        "cooldown": 8,
        "seconds": 5,
        "tip": "Proteção por 5 s e disparos devolvidos"
      }
    ]
  },
  "bolt": {
    "key": "7",
    "name": "Raio",
    "alt": "Tempestade · salta entre quatro alvos",
    "desc": "Eletrocute uma sombra. Alvos presos pelo Laço conduzem a descarga.",
    "color": "#83aaff",
    "ranks": [
      {
        "damage": 28,
        "cost": 17,
        "cooldown": 1.25,
        "tip": "28 de dano elétrico"
      },
      {
        "damage": 36,
        "cost": 16,
        "cooldown": 1.13,
        "tip": "36 de dano elétrico"
      },
      {
        "damage": 44,
        "cost": 15,
        "cooldown": 1.01,
        "tip": "44 de dano elétrico"
      }
    ]
  },
  "gust": {
    "key": "8",
    "name": "Vendaval",
    "alt": "Tufão · arremessa em todas as direções",
    "desc": "Afaste inimigos à frente. Quebre a Geada para causar dano extra.",
    "color": "#9cffe2",
    "ranks": [
      {
        "range": 5,
        "cost": 19,
        "cooldown": 2.8,
        "damage": 18,
        "tip": "Empurrão de até 5 m"
      },
      {
        "range": 7,
        "cost": 18,
        "cooldown": 2.5,
        "damage": 23,
        "tip": "Empurrão de até 7 m"
      },
      {
        "range": 9,
        "cost": 17,
        "cooldown": 2.1999999999999997,
        "damage": 28,
        "tip": "Empurrão de até 9 m"
      }
    ]
  },
  "drain": {
    "key": "9",
    "name": "Eclipse",
    "alt": "Colheita · drena as sombras ao redor",
    "desc": "Absorva parte da vida roubada de um alvo.",
    "color": "#ff7ca9",
    "ranks": [
      {
        "damage": 24,
        "cost": 24,
        "cooldown": 4,
        "tip": "24 de dano e até 12 de vida"
      },
      {
        "damage": 32,
        "cost": 23,
        "cooldown": 3.6,
        "tip": "32 de dano e até 16 de vida"
      },
      {
        "damage": 40,
        "cost": 22,
        "cooldown": 3.2,
        "tip": "40 de dano e até 20 de vida"
      }
    ]
  }
});
export const REFERENCE_SLOTS=freeze([
  "sword",
  "fire",
  "ice",
  "pull",
  "heal",
  "ward",
  "bolt",
  "gust",
  "drain"
]);
export const REFERENCE_STARTERS=freeze([
  "fire",
  "ice",
  "pull"
]);
export const REFERENCE_UNLOCK_CHAPTERS=freeze([
  0,
  1,
  2,
  3,
  4,
  5,
  6,
  7
]);
export const REFERENCE_GUARDIANS=freeze({
  "Fome da Loba": {
    "stats": [
      570,
      3.65,
      13
    ],
    "tint": "fire",
    "cue": "Saia da trilha do bote",
    "phases": [
      [
        "O faro",
        "Ela fareja seus passos. Mude de direção quando ela baixar a cabeça."
      ],
      [
        "Caçada",
        "O bote se alonga. Saia da trilha e ataque pelo flanco."
      ],
      [
        "Fome sem fim",
        "As brasas ficam na trilha. Salte ou recue."
      ]
    ]
  },
  "Remo de Caronte": {
    "stats": [
      690,
      2.1,
      15
    ],
    "tint": "ice",
    "cue": "Apare o disparo com a espada",
    "phases": [
      [
        "Óbolo",
        "O barqueiro ficou na margem. É a sombra do remo que cobra passagem."
      ],
      [
        "Contracorrente",
        "Erga a espada antes que o remo toque a água."
      ],
      [
        "Última margem",
        "As duas margens avançam. Apare um disparo para romper o casco."
      ]
    ]
  },
  "Minos": {
    "stats": [
      840,
      2.5,
      16
    ],
    "tint": "pull",
    "cue": "Laço + espada interrompe a sentença",
    "phases": [
      [
        "Confissão",
        "Conte as voltas da cauda. Cada uma anuncia um golpe."
      ],
      [
        "Sentença",
        "Prenda a cauda com Laço e corte o nó com a espada."
      ],
      [
        "Espiral",
        "Ele fechou a saída. Salte a última volta."
      ]
    ]
  },
  "Peso da Soberba": {
    "stats": [
      1050,
      1.95,
      20
    ],
    "tint": "bolt",
    "cue": "Salte o impacto ou use Laço + Raio",
    "phases": [
      [
        "Pedra",
        "O peso que dobrou os orgulhosos se ergueu. Salte quando ele cair."
      ],
      [
        "Fardo",
        "A pedra conduz o raio. Faça do laço um fio."
      ],
      [
        "Desmoronamento",
        "A montanha responde duas vezes. Observe o chão."
      ]
    ]
  },
  "Dragão do Lete": {
    "stats": [
      1140,
      2.8,
      17
    ],
    "tint": "drain",
    "cue": "Use Alento durante a inspiração",
    "phases": [
      [
        "A fenda",
        "A antiga fera sob o carro voltou. Saia do rastro do veneno."
      ],
      [
        "Esquecimento",
        "Ele bebe suas forças. Use Alento quando abrir as asas."
      ],
      [
        "Eunoé",
        "Lembre-se do bem. A cura também fere a fera."
      ]
    ]
  },
  "Véu do Indizível": {
    "stats": [
      1350,
      2.25,
      18
    ],
    "tint": "holy",
    "cue": "Mantenha Z e a mira no centro",
    "phases": [
      [
        "O primeiro arco",
        "O que o impede de ver está em você. Fixe a luz como fez nos círculos."
      ],
      [
        "As pétalas",
        "O olhar firme desfaz as pétalas antes que se fechem."
      ],
      [
        "O rosto",
        "Agora sustente o olhar. É seu rosto que a luz devolve."
      ]
    ]
  }
});
export const REFERENCE_RULES=freeze({
  "fixedDt": 0.016666666666666666,
  "motion": {
    "walkSpeed": 4.75,
    "sprintSpeed": 7.35,
    "guardSpeed": 2.32,
    "eyeHeight": 1.67,
    "aimMultiplier": 0.53,
    "slowMultiplier": 0.49,
    "chillMultiplier": 0.58,
    "jumpSpeed": 5.9,
    "dashSpeed": 23,
    "dashSeconds": 0.19,
    "dashEnergy": 22,
    "dashCooldown": 0.79,
    "dashCooldownSilent": 0.58
  },
  "camera": {
    "mouseRadiansPerUnit": 0.0023,
    "pitchMin": -1.49,
    "pitchMax": 1.49,
    "bobMax": 0.038,
    "eyeHeightResponse": 20,
    "aimGain": 0.46,
    "zoomFovDelta": 16
  },
  "combat": {
    "chargeSeconds": 0.85,
    "chargeMultiplier": 1.6,
    "initialMana": 100,
    "initialEnergy": 100,
    "initialHP": 100,
    "starHP": 4,
    "sword": {
      "range": 2.85,
      "cone": 0.96,
      "damage": 34,
      "comboDamage": 55,
      "wind": 0.39,
      "cooldown": 0.4,
      "finisherCooldown": 0.56
    },
    "guard": {
      "cone": 1.48,
      "perfectWindow": 0.33,
      "ordinaryEnergyCost": 19,
      "freezeNormal": 1.05,
      "freezePerfect": 2.2,
      "freezeBoss": 0.65
    },
    "manaRegen": 6.7,
    "energySprint": -10,
    "energyGuard": 2,
    "energyIdle": 21
  },
  "trial": {
    "iceSeconds": 6,
    "markSeconds": 2,
    "markMana": 25,
    "markEnergy": 40,
    "memoryFollowSpeed": 4.6,
    "memoryMaxGap": 6,
    "circleSeconds": 1.65,
    "circleRange": 14,
    "circleCone": 0.12
  }
});
export const REFERENCE_WAVES=freeze({
  "capacity": 7,
  "initialDelay": 3,
  "minInterval": 4,
  "maxInterval": 12,
  "initialCap": 2,
  "initialWave": 1,
  "maxWave": 3,
  "advanceDelay": 1.25,
  "retryDelay": 0.75,
  "despawnDistance": 39,
  "seedXor": 4275570
});
export const REFERENCE_CONTROLS=freeze({
  "move": [
    "KeyW",
    "KeyA",
    "KeyS",
    "KeyD"
  ],
  "run": [
    "ShiftLeft",
    "ShiftRight"
  ],
  "jump": [
    "Space"
  ],
  "dash": [
    "KeyC",
    "ControlLeft"
  ],
  "interact": [
    "KeyE"
  ],
  "primary": [
    "MouseLeft"
  ],
  "secondary": [
    "MouseRight"
  ],
  "slot": [
    "Digit1",
    "Digit2",
    "Digit3",
    "Digit4",
    "Digit5",
    "Digit6",
    "Digit7",
    "Digit8",
    "Digit9",
    "Wheel"
  ],
  "aim": [
    "KeyZ"
  ],
  "slow": [
    "KeyT"
  ],
  "freeLook": [
    "KeyL"
  ],
  "view": [
    "KeyV"
  ],
  "book": [
    "KeyU"
  ],
  "map": [
    "Tab"
  ],
  "atlas": [
    "KeyM"
  ],
  "pause": [
    "Escape",
    "KeyP"
  ],
  "skipScene": [
    "Space",
    "Enter"
  ]
});

// Deliberately game-specific pure policies, not implementations of movement,
// combat or rendering. Consumers use the authored constants rather than
// duplicate tables; the actual effects remain in their owner systems.
export function referenceGiftOrder(origin='fire'){
 if(!REFERENCE_STARTERS.includes(origin))origin='fire';
 return [origin,...REFERENCE_STARTERS.filter(x=>x!==origin),'heal','bolt','ward','gust','drain'];
}
export function referenceWavePressure(completed,total){
 if(!Number.isInteger(completed)||!Number.isInteger(total)||total<2||completed<0||completed>total)
  throw new RangeError('Invalid mission progress');
 if(completed===total)return null;
 const progress=completed/(total-1);
 return {cap:Math.min(REFERENCE_WAVES.capacity,2+completed),wave:1+Math.floor(2*progress),interval:12-8*progress};
}
export function referenceTrialPlan(chapter,origin='fire'){
 if(!Number.isInteger(chapter)||chapter<0||chapter>=REFERENCE_REGIONS.length)throw new RangeError('Unknown reference chapter');
 if(!REFERENCE_STARTERS.includes(origin))throw new RangeError('Invalid initial gift');
 if(chapter===0)return ['use',origin,origin];
 if(chapter===1)return ['sail','sail','sail'];
 if(chapter===2)return ['pull','pull','pull'];
 if(chapter===3)return ['ice+sword','ice+sword','ice+sword'];
 if(chapter===4)return ['guard','mana','aim','dash','energy','jump','guard-or-ward'];
 if(chapter===5)return ['use','memory+heal'];
 if(chapter===6)return ['fire','ice','pull','ward'];
 return ['contemplate','contemplate','contemplate'];
}
