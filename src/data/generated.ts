import type { BossPattern, BossSkill, ItemBase, MonsterDef, MonsterInfo, Rarity } from './content.ts';
import type { PassiveDef, StageDef, WeaponDef } from './saga.ts';
import type { TreeNode } from './tree.ts';
import type { ClassId, StatKey, Stats } from '../sim/types.ts';

export const RULES = {
  "hp_base": 60,
  "hp_per_vigor": 10,
  "hp_per_level": 6,
  "mp_base": 20,
  "mp_per_mind": 6,
  "atk_base": 4,
  "atk_per_main": 1.5,
  "def_per_vigor": 0.4,
  "speed_base": 4,
  "speed_per_agility": 0.03,
  "speed_bonus_max": 2,
  "crit_base": 0.05,
  "crit_per_agility": 0.005,
  "crit_max": 0.5,
  "crit_mult": 1.5,
  "exp_need_base": 40,
  "exp_need_power": 1.5,
  "stat_points_per_level": 2,
  "run_need_base": 30,
  "run_need_per_level": 24,
  "weapon_max": 6,
  "weapon_slots": 4,
  "passive_max": 5,
  "passive_slots": 4,
  "rerolls": 2,
  "pick_timeout": 20,
  "dash_cd": 4,
  "dash_len": 3.6,
  "dash_invuln": 0.5,
  "dash_mult": 1.8,
  "hit_invuln": 0.4,
  "run_respawn": 12,
  "run_regen": 0.003,
  "potion_heal": 0.3,
  "gold_drop_chance": 0.05,
  "potion_drop_chance": 0.012,
  "magnet_range": 2.4,
  "max_gems": 220,
  "elite_hp_mult": 2.5,
  "named_elite_hp_mult": 0.5,
  "time_hp_ramp": 0.6,
  "party_hp": 0.25,
  "party_count": 0.5,
  "boss_phase_spawn": 0.45,
  "lose_exp_frac": 0.4,
  "first_clear_rarity": 2,
  "clear_rarity": 1,
  "forge_base": 30,
  "forge_per_tier": 25,
  "sell_base": 4,
  "sell_per_ilvl": 3,
  "bag_max": 24,
  "seal_gate": 9,
  "under_gate": 8
};

export const BOSS_SKILLS: Record<BossPattern, BossSkill> = {
  "slam": {
    "name": "내려찍기",
    "mult": 1.3,
    "count": 0,
    "speed": 0,
    "reach": 0,
    "desc": "사거리 안의 모두를 친다. 예비동작은 요괴마다 다르다(요괴.csv)"
  },
  "burst": {
    "name": "사방탄",
    "windup": 0.7,
    "mult": 0.8,
    "count": 12,
    "speed": 6.5,
    "reach": 14,
    "desc": "둘레로 탄을 흩뿌린다"
  },
  "charge": {
    "name": "돌진",
    "windup": 0.8,
    "mult": 1.5,
    "count": 0,
    "speed": 0,
    "reach": 7,
    "desc": "겨눈 쪽으로 내달리며 스친 사람을 친다"
  },
  "summon": {
    "name": "불러내기",
    "mult": 1,
    "count": 5,
    "speed": 0,
    "reach": 3.5,
    "rest": 1.2,
    "desc": "둘레에 그 편의 잡졸을 불러낸다"
  }
};

export const MONSTERS: Record<string, MonsterDef> = {
  "imp": {
    "name": "잡귀",
    "hp": 30,
    "atk": 7,
    "def": 1,
    "speed": 3.2,
    "radius": 0.35,
    "aggro": 7,
    "range": 1,
    "windup": 0.35,
    "cooldown": 1,
    "exp": 8
  },
  "hound": {
    "name": "불개",
    "hp": 20,
    "atk": 6,
    "def": 0,
    "speed": 4.6,
    "radius": 0.3,
    "aggro": 8,
    "range": 0.9,
    "windup": 0.25,
    "cooldown": 0.8,
    "exp": 10
  },
  "wraith": {
    "name": "원귀",
    "hp": 22,
    "atk": 9,
    "def": 0,
    "speed": 2.6,
    "radius": 0.35,
    "aggro": 9,
    "range": 6.5,
    "windup": 0.5,
    "cooldown": 1.6,
    "exp": 12,
    "shot": 8
  },
  "ogre": {
    "name": "두억시니",
    "hp": 160,
    "atk": 14,
    "def": 4,
    "speed": 2.4,
    "radius": 0.6,
    "aggro": 9,
    "range": 1.4,
    "windup": 0.6,
    "cooldown": 1.4,
    "exp": 60
  },
  "serpent": {
    "name": "이무기",
    "hp": 600,
    "atk": 22,
    "def": 6,
    "speed": 2.8,
    "radius": 0.8,
    "aggro": 11,
    "range": 1.8,
    "windup": 0.7,
    "cooldown": 1.2,
    "exp": 300
  },
  "b_ogre": {
    "name": "큰 두억시니",
    "hp": 900,
    "atk": 16,
    "def": 4,
    "speed": 2.6,
    "radius": 0.8,
    "aggro": 99,
    "range": 2,
    "windup": 0.7,
    "cooldown": 1.6,
    "exp": 400,
    "look": "ogre",
    "scale": 1.35,
    "patterns": [
      "slam",
      "summon"
    ]
  },
  "b_serpent": {
    "name": "등룡곡의 이무기",
    "hp": 1020,
    "atk": 17,
    "def": 5,
    "speed": 3,
    "radius": 0.9,
    "aggro": 99,
    "range": 2.2,
    "windup": 0.7,
    "cooldown": 1.5,
    "exp": 500,
    "look": "serpent",
    "scale": 1.3,
    "patterns": [
      "charge",
      "burst"
    ]
  },
  "seolsan": {
    "name": "설산마",
    "hp": 1140,
    "atk": 17,
    "def": 5,
    "speed": 2.7,
    "radius": 0.9,
    "aggro": 99,
    "range": 2.4,
    "windup": 0.75,
    "cooldown": 1.5,
    "exp": 600,
    "look": "ogre",
    "scale": 1.5,
    "hue": 150,
    "patterns": [
      "slam",
      "burst",
      "slam",
      "summon"
    ]
  },
  "galgi": {
    "name": "갈기수",
    "hp": 1080,
    "atk": 17,
    "def": 4,
    "speed": 3.6,
    "radius": 0.85,
    "aggro": 99,
    "range": 2,
    "windup": 0.6,
    "cooldown": 1.3,
    "exp": 700,
    "look": "hound",
    "scale": 2.6,
    "hue": 60,
    "patterns": [
      "charge",
      "charge",
      "summon"
    ]
  },
  "gapryong": {
    "name": "갑룡수",
    "hp": 780,
    "atk": 17,
    "def": 7,
    "speed": 2.9,
    "radius": 0.95,
    "aggro": 99,
    "range": 2.4,
    "windup": 0.7,
    "cooldown": 1.5,
    "exp": 700,
    "look": "serpent",
    "scale": 1.5,
    "hue": 40,
    "patterns": [
      "slam",
      "charge",
      "burst"
    ]
  },
  "daewangho": {
    "name": "대왕호",
    "hp": 1200,
    "atk": 18,
    "def": 5,
    "speed": 3.9,
    "radius": 0.9,
    "aggro": 99,
    "range": 2.2,
    "windup": 0.55,
    "cooldown": 1.2,
    "exp": 900,
    "look": "hound",
    "scale": 3,
    "hue": 200,
    "patterns": [
      "charge",
      "slam",
      "charge",
      "burst"
    ]
  },
  "suho": {
    "name": "수호마장",
    "hp": 780,
    "atk": 17,
    "def": 8,
    "speed": 2.5,
    "radius": 0.9,
    "aggro": 99,
    "range": 2.3,
    "windup": 0.75,
    "cooldown": 1.6,
    "exp": 800,
    "look": "ogre",
    "scale": 1.4,
    "hue": 220,
    "patterns": [
      "slam",
      "slam",
      "burst"
    ]
  },
  "jeoksal": {
    "name": "적살마",
    "hp": 1260,
    "atk": 18,
    "def": 5,
    "speed": 3,
    "radius": 0.85,
    "aggro": 99,
    "range": 2.4,
    "windup": 0.65,
    "cooldown": 1.3,
    "exp": 1100,
    "look": "wraith",
    "scale": 2,
    "hue": 130,
    "patterns": [
      "burst",
      "charge",
      "summon",
      "slam"
    ]
  },
  "seogok": {
    "name": "서곡마군",
    "hp": 900,
    "atk": 17,
    "def": 5,
    "speed": 2.9,
    "radius": 0.85,
    "aggro": 99,
    "range": 2.2,
    "windup": 0.65,
    "cooldown": 1.4,
    "exp": 1000,
    "look": "wraith",
    "scale": 1.8,
    "hue": 60,
    "patterns": [
      "burst",
      "summon",
      "burst",
      "charge"
    ]
  },
  "dongak": {
    "name": "동악마군",
    "hp": 960,
    "atk": 18,
    "def": 7,
    "speed": 2.8,
    "radius": 0.9,
    "aggro": 99,
    "range": 2.4,
    "windup": 0.7,
    "cooldown": 1.4,
    "exp": 1000,
    "look": "ogre",
    "scale": 1.6,
    "hue": 280,
    "patterns": [
      "slam",
      "charge",
      "slam",
      "burst"
    ]
  },
  "heukcheon": {
    "name": "흑천마존",
    "hp": 1680,
    "atk": 19,
    "def": 7,
    "speed": 3.2,
    "radius": 0.95,
    "aggro": 99,
    "range": 2.6,
    "windup": 0.6,
    "cooldown": 1.1,
    "exp": 2000,
    "look": "ogre",
    "scale": 1.9,
    "hue": 250,
    "patterns": [
      "slam",
      "burst",
      "charge",
      "summon",
      "charge",
      "burst"
    ]
  }
};

export const MONSTER_INFO: Record<string, MonsterInfo> = {
  "imp": {
    "group": "층의 요괴",
    "grade": "잡졸",
    "exorcism": "살 정",
    "note": "층의 요괴"
  },
  "hound": {
    "group": "층의 요괴",
    "grade": "잡졸",
    "exorcism": "살",
    "note": "층의 요괴"
  },
  "wraith": {
    "group": "층의 요괴",
    "grade": "잡졸",
    "exorcism": "정",
    "note": "층의 요괴"
  },
  "ogre": {
    "group": "층의 요괴",
    "grade": "큰 요괴",
    "exorcism": "살",
    "note": "층의 요괴"
  },
  "serpent": {
    "group": "층의 요괴",
    "grade": "큰 요괴",
    "exorcism": "살",
    "note": "층의 요괴"
  },
  "b_ogre": {
    "group": "층의 요괴",
    "grade": "우두머리",
    "exorcism": "살",
    "note": "층의 요괴"
  },
  "b_serpent": {
    "group": "층의 요괴",
    "grade": "우두머리",
    "exorcism": "살",
    "note": "층의 요괴"
  },
  "seolsan": {
    "group": "지상의 우두머리",
    "grade": "우두머리",
    "exorcism": "살",
    "note": "설산마"
  },
  "galgi": {
    "group": "지상의 우두머리",
    "grade": "우두머리",
    "exorcism": "살",
    "note": "갈기수"
  },
  "gapryong": {
    "group": "지상의 우두머리",
    "grade": "우두머리",
    "exorcism": "살",
    "note": "갑룡수"
  },
  "daewangho": {
    "group": "지상의 우두머리",
    "grade": "우두머리",
    "exorcism": "살",
    "note": "대왕호"
  },
  "suho": {
    "group": "군단",
    "grade": "우두머리",
    "exorcism": "",
    "note": "수호마장"
  },
  "jeoksal": {
    "group": "군단",
    "grade": "우두머리",
    "exorcism": "봉",
    "note": "적살마"
  },
  "seogok": {
    "group": "군단",
    "grade": "우두머리",
    "exorcism": "",
    "note": "서곡마군"
  },
  "dongak": {
    "group": "군단",
    "grade": "우두머리",
    "exorcism": "",
    "note": "동악마군"
  },
  "heukcheon": {
    "group": "군단",
    "grade": "우두머리",
    "exorcism": "",
    "note": "흑천마존"
  }
};

export const CLASS_ROWS: Record<ClassId, { name: string; path: string; main: StatKey; base: Stats; growth: Stats; starter: string; second: string }> = {
  "blade": {
    "name": "검객",
    "path": "검로",
    "main": "might",
    "base": {
      "might": 8,
      "vigor": 8,
      "mind": 2,
      "agility": 4
    },
    "growth": {
      "might": 2,
      "vigor": 2,
      "mind": 0,
      "agility": 1
    },
    "starter": "dan",
    "second": "hoe"
  },
  "archer": {
    "name": "궁사",
    "path": "궁로",
    "main": "agility",
    "base": {
      "might": 4,
      "vigor": 5,
      "mind": 3,
      "agility": 9
    },
    "growth": {
      "might": 1,
      "vigor": 1,
      "mind": 0,
      "agility": 3
    },
    "starter": "yuseong",
    "second": "sansi"
  },
  "mystic": {
    "name": "술사",
    "path": "주로",
    "main": "mind",
    "base": {
      "might": 2,
      "vigor": 5,
      "mind": 10,
      "agility": 4
    },
    "growth": {
      "might": 0,
      "vigor": 1,
      "mind": 3,
      "agility": 1
    },
    "starter": "yeongtan",
    "second": "pokbu"
  }
};

export const PASSIVES: Record<string, PassiveDef> = {
  "might": {
    "name": "근골",
    "desc": "피해 +12%",
    "key": "dmg",
    "per": 0.12
  },
  "haste": {
    "name": "정심수",
    "desc": "재사용 시간 -7%",
    "key": "cd",
    "per": -0.07,
    "power": true
  },
  "area": {
    "name": "유황",
    "desc": "공격 범위 +10%",
    "key": "area",
    "per": 0.1
  },
  "speed": {
    "name": "답운혜",
    "desc": "이동 속도 +7%",
    "key": "speed",
    "per": 0.07
  },
  "vigor": {
    "name": "산삼",
    "desc": "최대 체력 +15%, 회복 증가",
    "key": "hp",
    "per": 0.15,
    "extraKey": "regen",
    "extraPer": 0.0025
  },
  "armor": {
    "name": "창린갑",
    "desc": "받는 피해 -7%",
    "key": "armor",
    "per": -0.07
  },
  "magnet": {
    "name": "계수나무 가지",
    "desc": "줍는 범위 +35%",
    "key": "magnet",
    "per": 0.35
  },
  "crit": {
    "name": "주작깃",
    "desc": "치명타 확률 +7%",
    "key": "crit",
    "per": 0.07
  },
  "exp": {
    "name": "석이",
    "desc": "얻는 경험 +10%",
    "key": "exp",
    "per": 0.1
  }
};

export const WEAPONS: Record<string, WeaponDef> = {
  "dan": {
    "name": "단절",
    "path": "검로",
    "kind": "arc",
    "desc": "가까운 적 쪽으로 한 칼 벤다",
    "base": {
      "cd": 0.9,
      "mult": 1.2,
      "range": 1.9,
      "arcDeg": 120
    },
    "up": [
      {
        "mult": 0.3
      },
      {
        "range": 0.3,
        "arcDeg": 20
      },
      {
        "mult": 0.3
      },
      {
        "cd": -0.15
      },
      {
        "mult": 0.5,
        "arcDeg": 40
      }
    ],
    "evolve": {
      "with": "haste",
      "to": "dan2"
    }
  },
  "hoe": {
    "name": "회환",
    "path": "검로",
    "kind": "arc",
    "desc": "몸을 돌려 둘레를 모두 벤다",
    "base": {
      "cd": 3.2,
      "mult": 1.5,
      "range": 2.3,
      "arcDeg": 360
    },
    "up": [
      {
        "mult": 0.3
      },
      {
        "range": 0.4
      },
      {
        "cd": -0.5
      },
      {
        "mult": 0.4
      },
      {
        "cd": -0.4,
        "range": 0.5
      }
    ],
    "evolve": {
      "with": "area",
      "to": "hoe2"
    }
  },
  "yuseong": {
    "name": "유성",
    "path": "궁로",
    "kind": "shot",
    "desc": "가까운 적에게 화살 한 발",
    "base": {
      "cd": 0.75,
      "mult": 1,
      "range": 10,
      "speed": 16,
      "count": 1,
      "spreadDeg": 8
    },
    "up": [
      {
        "mult": 0.25
      },
      {
        "count": 1
      },
      {
        "pierce": 1
      },
      {
        "cd": -0.12
      },
      {
        "mult": 0.25,
        "count": 1
      }
    ],
    "evolve": {
      "with": "crit",
      "to": "yuseong2"
    }
  },
  "sansi": {
    "name": "산시",
    "path": "궁로",
    "kind": "shot",
    "desc": "부채꼴로 여러 발을 흩어 쏜다",
    "base": {
      "cd": 2.6,
      "mult": 0.7,
      "range": 8,
      "speed": 14,
      "count": 5,
      "spreadDeg": 12
    },
    "up": [
      {
        "count": 2
      },
      {
        "mult": 0.2
      },
      {
        "cd": -0.4
      },
      {
        "count": 2
      },
      {
        "mult": 0.3,
        "pierce": 1
      }
    ],
    "evolve": {
      "with": "speed",
      "to": "sansi2"
    }
  },
  "gwantong": {
    "name": "관통",
    "path": "궁로",
    "kind": "shot",
    "desc": "줄지어 선 적을 모두 꿰뚫는다",
    "base": {
      "cd": 3.5,
      "mult": 2.4,
      "range": 14,
      "speed": 20,
      "count": 1,
      "spreadDeg": 10,
      "pierce": 99
    },
    "up": [
      {
        "mult": 0.5
      },
      {
        "cd": -0.5
      },
      {
        "mult": 0.6
      },
      {
        "count": 1
      },
      {
        "cd": -0.6,
        "mult": 0.6
      }
    ],
    "evolve": {
      "with": "might",
      "to": "gwantong2"
    }
  },
  "yeongtan": {
    "name": "영탄",
    "path": "주로",
    "kind": "bomb",
    "desc": "닿으면 작게 터지는 영력 덩이",
    "base": {
      "cd": 0.9,
      "mult": 1,
      "range": 9,
      "speed": 11,
      "count": 1,
      "spreadDeg": 14,
      "explode": 1.1
    },
    "up": [
      {
        "mult": 0.25
      },
      {
        "explode": 0.3
      },
      {
        "count": 1
      },
      {
        "cd": -0.15
      },
      {
        "mult": 0.3,
        "explode": 0.3
      }
    ],
    "evolve": {
      "with": "exp",
      "to": "yeongtan2"
    }
  },
  "pokbu": {
    "name": "폭부",
    "path": "주로",
    "kind": "bomb",
    "desc": "크게 터지는 부적을 던진다",
    "base": {
      "cd": 3,
      "mult": 2,
      "range": 8,
      "speed": 10,
      "count": 1,
      "spreadDeg": 18,
      "explode": 2.2
    },
    "up": [
      {
        "mult": 0.4
      },
      {
        "explode": 0.4
      },
      {
        "count": 1
      },
      {
        "cd": -0.5
      },
      {
        "mult": 0.6,
        "explode": 0.4
      }
    ],
    "evolve": {
      "with": "magnet",
      "to": "pokbu2"
    }
  },
  "jeonghwa": {
    "name": "정화진",
    "path": "주로",
    "kind": "aura",
    "desc": "발밑의 원이 적을 씻고 일행을 낫게 한다",
    "base": {
      "cd": 1,
      "mult": 0.45,
      "range": 2.4,
      "heal": 1
    },
    "up": [
      {
        "range": 0.4
      },
      {
        "mult": 0.15
      },
      {
        "heal": 1
      },
      {
        "range": 0.4
      },
      {
        "cd": -0.2,
        "mult": 0.25
      }
    ],
    "evolve": {
      "with": "vigor",
      "to": "jeonghwa2"
    }
  },
  "gwebong": {
    "name": "궤봉",
    "path": "주로",
    "kind": "orbit",
    "desc": "궤에서 나온 혼불이 둘레를 돈다",
    "base": {
      "mult": 0.7,
      "range": 2,
      "speed": 3,
      "count": 2
    },
    "up": [
      {
        "count": 1
      },
      {
        "mult": 0.2
      },
      {
        "range": 0.4
      },
      {
        "count": 1
      },
      {
        "mult": 0.3,
        "speed": 1
      }
    ],
    "evolve": {
      "with": "armor",
      "to": "gwebong2"
    }
  },
  "dan2": {
    "name": "연환단절",
    "path": "검로",
    "kind": "arc",
    "desc": "쉬지 않고 넓게 벤다",
    "base": {
      "cd": 0.4,
      "mult": 3.2,
      "range": 2.8,
      "arcDeg": 200
    },
    "up": [],
    "evolved": true
  },
  "hoe2": {
    "name": "선풍회환",
    "path": "검로",
    "kind": "arc",
    "desc": "큰 회오리가 둘레를 쓸어 낸다",
    "base": {
      "cd": 1.3,
      "mult": 4,
      "range": 4.4,
      "arcDeg": 360
    },
    "up": [],
    "evolved": true
  },
  "yuseong2": {
    "name": "유성우",
    "path": "궁로",
    "kind": "shot",
    "desc": "꿰뚫는 화살 다섯 발을 잇달아 쏜다",
    "base": {
      "cd": 0.3,
      "mult": 2,
      "range": 11,
      "speed": 18,
      "count": 5,
      "spreadDeg": 7,
      "pierce": 3
    },
    "up": [],
    "evolved": true
  },
  "sansi2": {
    "name": "만천산시",
    "path": "궁로",
    "kind": "shot",
    "desc": "사방으로 화살을 흩뿌린다",
    "base": {
      "cd": 1.3,
      "mult": 1.9,
      "range": 9,
      "speed": 15,
      "count": 18,
      "spreadDeg": 20,
      "pierce": 2
    },
    "up": [],
    "evolved": true
  },
  "gwantong2": {
    "name": "파진관통",
    "path": "궁로",
    "kind": "shot",
    "desc": "진을 깨는 굵은 세 줄기",
    "base": {
      "cd": 1.4,
      "mult": 6.5,
      "range": 16,
      "speed": 22,
      "count": 3,
      "spreadDeg": 12,
      "pierce": 99
    },
    "up": [],
    "evolved": true
  },
  "yeongtan2": {
    "name": "연쇄영탄",
    "path": "주로",
    "kind": "bomb",
    "desc": "크게 터지는 영력 덩이 넷",
    "base": {
      "cd": 0.42,
      "mult": 2.4,
      "range": 10,
      "speed": 13,
      "count": 4,
      "spreadDeg": 16,
      "explode": 2.2
    },
    "up": [],
    "evolved": true
  },
  "pokbu2": {
    "name": "천뢰폭부",
    "path": "주로",
    "kind": "bomb",
    "desc": "벼락 같은 부적 넷이 넓게 터진다",
    "base": {
      "cd": 1.3,
      "mult": 5.2,
      "range": 9,
      "speed": 12,
      "count": 4,
      "spreadDeg": 24,
      "explode": 3.8
    },
    "up": [],
    "evolved": true
  },
  "jeonghwa2": {
    "name": "대정화진",
    "path": "주로",
    "kind": "aura",
    "desc": "넓은 원이 쉬지 않고 씻고 낫게 한다",
    "base": {
      "cd": 0.5,
      "mult": 1.3,
      "range": 4.6,
      "heal": 3
    },
    "up": [],
    "evolved": true
  },
  "gwebong2": {
    "name": "혼불진",
    "path": "주로",
    "kind": "orbit",
    "desc": "혼불 여덟이 넓게 돈다",
    "base": {
      "mult": 2.2,
      "range": 3.2,
      "speed": 5,
      "count": 8
    },
    "up": [],
    "evolved": true
  },
  "cheongeom": {
    "name": "천검난무",
    "path": "검로",
    "kind": "arc",
    "desc": "금빛 검기 여덟 줄기가 앞을 엇갈려 벤다",
    "base": {
      "cd": 7,
      "mult": 2.4,
      "range": 4.6,
      "arcDeg": 160,
      "volleys": 8,
      "volleyGap": 0.1,
      "windup": 0.25
    },
    "up": [],
    "evolved": true,
    "combo": [
      "dan",
      "hoe"
    ]
  },
  "mansi": {
    "name": "만시천강",
    "path": "궁로",
    "kind": "rain",
    "desc": "하늘로 쏘아 올린 화살이 비가 되어 적 위로 쏟아진다",
    "base": {
      "cd": 9,
      "mult": 2.2,
      "range": 10,
      "count": 4,
      "explode": 1.1,
      "volleys": 8,
      "volleyGap": 0.12,
      "windup": 0.35
    },
    "up": [],
    "evolved": true,
    "combo": [
      "yuseong",
      "sansi"
    ]
  },
  "bongma": {
    "name": "봉마뇌진",
    "path": "주로",
    "kind": "rain",
    "desc": "부적이 적을 묶고 하늘에서 벼락을 부른다",
    "base": {
      "cd": 10,
      "mult": 3.4,
      "range": 9,
      "count": 3,
      "explode": 1.8,
      "volleys": 5,
      "volleyGap": 0.24,
      "windup": 0.35
    },
    "up": [],
    "evolved": true,
    "combo": [
      "yeongtan",
      "pokbu"
    ]
  },
  "noejeong": {
    "name": "뇌정관일",
    "path": "궁로",
    "kind": "shot",
    "desc": "번개를 실은 화살이 줄지어 선 적을 꿰뚫는다",
    "base": {
      "cd": 8,
      "mult": 7,
      "range": 16,
      "speed": 34,
      "count": 1,
      "pierce": 99,
      "volleys": 3,
      "volleyGap": 0.22,
      "windup": 0.3
    },
    "up": [],
    "evolved": true,
    "combo": [
      "gwantong",
      "yeongtan"
    ]
  },
  "yeonhwa": {
    "name": "혼불연화",
    "path": "주로",
    "kind": "aura",
    "desc": "혼불이 연꽃으로 피어 둘레를 사르고 일행을 낫게 한다",
    "base": {
      "cd": 10,
      "mult": 3,
      "range": 5,
      "heal": 4,
      "volleys": 4,
      "volleyGap": 0.4,
      "windup": 0.3
    },
    "up": [],
    "evolved": true,
    "combo": [
      "jeonghwa",
      "gwebong"
    ]
  },
  "hwaryun": {
    "name": "화륜선풍",
    "path": "검로",
    "kind": "arc",
    "desc": "부적의 불을 회오리에 실어 둘레를 열 번 휩쓴다",
    "base": {
      "cd": 8,
      "mult": 2,
      "range": 3.8,
      "arcDeg": 360,
      "volleys": 10,
      "volleyGap": 0.12,
      "windup": 0.3
    },
    "up": [],
    "evolved": true,
    "combo": [
      "hoe",
      "pokbu"
    ]
  }
};

export const TREE: Record<string, TreeNode> = {
  "gam": {
    "name": "기맥 열기",
    "tier": 1,
    "col": 1.5,
    "max": 3,
    "req": [],
    "per": {
      "dmg": 0.05
    },
    "text": "피해 +5%"
  },
  "a2": {
    "name": "예기",
    "tier": 2,
    "col": 0,
    "max": 3,
    "req": [
      "gam"
    ],
    "per": {
      "crit": 0.04
    },
    "text": "치명타 확률 +4%"
  },
  "a3": {
    "name": "연환",
    "tier": 3,
    "col": 0,
    "max": 3,
    "req": [
      "a2"
    ],
    "per": {
      "cd": 0.04
    },
    "text": "재사용 시간 -4%"
  },
  "a4": {
    "name": "확산",
    "tier": 4,
    "col": 0,
    "max": 3,
    "req": [
      "a3"
    ],
    "per": {
      "area": 0.06
    },
    "text": "공격 범위 +6%"
  },
  "b2": {
    "name": "숙련",
    "tier": 2,
    "col": 1,
    "max": 2,
    "req": [
      "gam"
    ],
    "per": {
      "startLv": 1
    },
    "text": "첫 무공이 한 단계 높게 시작한다"
  },
  "b3": {
    "name": "겸수",
    "tier": 3,
    "col": 1,
    "max": 1,
    "req": [
      "b2"
    ],
    "per": {
      "second": 1
    },
    "text": "제 길의 둘째 무공을 들고 시작한다"
  },
  "b4": {
    "name": "재량",
    "tier": 4,
    "col": 1,
    "max": 2,
    "req": [
      "b3"
    ],
    "per": {
      "rerolls": 1
    },
    "text": "다시 뽑기 +1"
  },
  "c2": {
    "name": "강골",
    "tier": 2,
    "col": 2,
    "max": 3,
    "req": [
      "gam"
    ],
    "per": {
      "hp": 0.08
    },
    "text": "최대 체력 +8%"
  },
  "c3": {
    "name": "호체",
    "tier": 3,
    "col": 2,
    "max": 3,
    "req": [
      "c2"
    ],
    "per": {
      "armor": 0.04
    },
    "text": "받는 피해 -4%"
  },
  "c4": {
    "name": "경신",
    "tier": 4,
    "col": 2,
    "max": 2,
    "req": [
      "c3"
    ],
    "per": {
      "dashCd": 0.5,
      "regen": 0.001
    },
    "text": "보법 재사용 -0.5초, 회복 증가"
  },
  "d2": {
    "name": "재물운",
    "tier": 2,
    "col": 3,
    "max": 3,
    "req": [
      "gam"
    ],
    "per": {
      "gold": 0.1
    },
    "text": "판에서 줍는 금화 +10%"
  },
  "d3": {
    "name": "깨달음",
    "tier": 3,
    "col": 3,
    "max": 3,
    "req": [
      "d2"
    ],
    "per": {
      "exp": 0.05
    },
    "text": "판에서 얻는 경험 +5%"
  },
  "d4": {
    "name": "감응",
    "tier": 4,
    "col": 3,
    "max": 2,
    "req": [
      "d3"
    ],
    "per": {
      "magnet": 0.2
    },
    "text": "줍는 범위 +20%"
  },
  "s1": {
    "name": "파사",
    "tier": 5,
    "col": 0.5,
    "max": 2,
    "req": [
      "a4",
      "b4"
    ],
    "per": {
      "dmg": 0.1
    },
    "text": "피해 +10%"
  },
  "s2": {
    "name": "기사회생",
    "tier": 5,
    "col": 2.5,
    "max": 1,
    "req": [
      "c4",
      "d4"
    ],
    "per": {
      "revives": 1
    },
    "text": "판마다 한 번, 쓰러지는 대신 체력 절반으로 버틴다"
  },
  "seal": {
    "name": "봉인경",
    "tier": 6,
    "col": 1.5,
    "max": 1,
    "req": [
      "s1",
      "s2"
    ],
    "gate": 9,
    "per": {
      "slots": 1
    },
    "text": "무공을 하나 더 지닐 수 있다"
  }
};

export const STAGES: Record<number, StageDef> = {
  "1": {
    "title": "남은 이름은 조각뿐이다",
    "place": "서관진 바깥 들",
    "intro": [
      "천문이 세 사람을 한 길로 보냈다.",
      "마을 밖에 마물이 늘었다. 사람들이 찾는 월혼도는 부러진 짝의 조각이다."
    ],
    "outro": [
      "아래로 가려면 증표가 먼저라고 한다."
    ],
    "duration": 150,
    "hp": 1,
    "atk": 1,
    "base": 10,
    "grow": 0.3,
    "cap": 70,
    "waves": [
      {
        "t": 0,
        "types": [
          "imp"
        ]
      },
      {
        "t": 45,
        "types": [
          "imp",
          "imp",
          "hound"
        ]
      },
      {
        "t": 100,
        "types": [
          "imp",
          "hound",
          "wraith"
        ]
      }
    ],
    "elites": [
      {
        "t": 80,
        "type": "ogre"
      }
    ],
    "bosses": [
      "b_ogre"
    ],
    "exp": 140,
    "gold": 40,
    "tint": "rgba(70,110,60,0.22)"
  },
  "2": {
    "title": "봉인된 성이 문을 숨긴다",
    "place": "등룡곡",
    "intro": [
      "길이 창성으로 이어진다. 봉인된 뒤로 죽음의 땅이다.",
      "등룡곡의 창성굴은 열리지 않는다."
    ],
    "outro": [
      "문은 설산마의 재료와 유황으로 만든 폭약이라야 열린다고 한다."
    ],
    "duration": 170,
    "hp": 1.6,
    "atk": 1.25,
    "base": 12,
    "grow": 0.34,
    "cap": 85,
    "waves": [
      {
        "t": 0,
        "types": [
          "imp",
          "hound"
        ]
      },
      {
        "t": 50,
        "types": [
          "imp",
          "hound",
          "wraith"
        ]
      },
      {
        "t": 120,
        "types": [
          "hound",
          "wraith",
          "imp",
          "ogre"
        ]
      }
    ],
    "elites": [
      {
        "t": 70,
        "type": "ogre"
      },
      {
        "t": 130,
        "type": "ogre"
      }
    ],
    "bosses": [
      "b_serpent"
    ],
    "exp": 240,
    "gold": 60,
    "tint": "rgba(90,80,60,0.22)"
  },
  "3": {
    "title": "문은 재료로 열린다",
    "place": "설산마의 산",
    "intro": [
      "폭약에는 설산마의 재료가 든다.",
      "포 씨는 화로 앞에서 기다린다."
    ],
    "outro": [
      "폭약으로 창성굴 문이 열린다. 아들은 굴 안에 있다."
    ],
    "duration": 180,
    "hp": 2.3,
    "atk": 1.5,
    "base": 13,
    "grow": 0.36,
    "cap": 95,
    "waves": [
      {
        "t": 0,
        "types": [
          "imp",
          "wraith"
        ]
      },
      {
        "t": 60,
        "types": [
          "imp",
          "wraith",
          "hound",
          "hound"
        ]
      },
      {
        "t": 130,
        "types": [
          "wraith",
          "hound",
          "ogre"
        ]
      }
    ],
    "elites": [
      {
        "t": 60,
        "type": "ogre"
      },
      {
        "t": 120,
        "type": "serpent"
      }
    ],
    "bosses": [
      "seolsan"
    ],
    "exp": 360,
    "gold": 80,
    "tint": "rgba(170,190,220,0.2)"
  },
  "4": {
    "title": "저주받은 돌은 물로 가른다",
    "place": "청림곡",
    "intro": [
      "천성석을 가르려면 정심수가 있어야 한다.",
      "청림곡의 갈기수가 죽으면 계수나무 가지가 떨어진다."
    ],
    "outro": [
      "가지가 물이 있는 곳을 가리킨다."
    ],
    "duration": 190,
    "hp": 3.1,
    "atk": 1.8,
    "base": 14,
    "grow": 0.38,
    "cap": 105,
    "waves": [
      {
        "t": 0,
        "types": [
          "hound",
          "imp"
        ]
      },
      {
        "t": 60,
        "types": [
          "hound",
          "hound",
          "imp",
          "wraith"
        ]
      },
      {
        "t": 130,
        "types": [
          "hound",
          "wraith",
          "ogre"
        ]
      }
    ],
    "elites": [
      {
        "t": 60,
        "type": "ogre"
      },
      {
        "t": 125,
        "type": "serpent"
      }
    ],
    "bosses": [
      "galgi"
    ],
    "exp": 500,
    "gold": 100,
    "tint": "rgba(40,120,80,0.25)"
  },
  "5": {
    "title": "증표는 왕실의 피가 읽는다",
    "place": "천성석",
    "intro": [
      "정심수를 부으니 돌이 갈라지고 칼이 박혀 있다. 힘으로는 빠지지 않는다.",
      "진소율이 필사의 글을 외는 동안 버틴다."
    ],
    "outro": [
      "칼이 뽑힌다. 손잡이에 청명검이라 적혀 있다."
    ],
    "duration": 240,
    "hp": 4.1,
    "atk": 2.1,
    "base": 16,
    "grow": 0.42,
    "cap": 125,
    "waves": [
      {
        "t": 0,
        "types": [
          "imp",
          "wraith"
        ]
      },
      {
        "t": 60,
        "types": [
          "imp",
          "wraith",
          "hound"
        ]
      },
      {
        "t": 140,
        "types": [
          "wraith",
          "hound",
          "ogre",
          "imp"
        ]
      },
      {
        "t": 200,
        "types": [
          "ogre",
          "wraith",
          "hound"
        ]
      }
    ],
    "elites": [
      {
        "t": 70,
        "type": "ogre"
      },
      {
        "t": 140,
        "type": "serpent"
      },
      {
        "t": 200,
        "type": "serpent"
      }
    ],
    "bosses": [],
    "exp": 660,
    "gold": 120,
    "tint": "rgba(120,120,160,0.22)"
  },
  "6": {
    "title": "대업 옆에 한 사람이 있다",
    "place": "운림촌",
    "intro": [
      "설무진만 밟는 곁가지다. 운림촌에 하린과 하 부인이 있다.",
      "병을 고칠 산삼을 구하는 길에 마물이 몰린다."
    ],
    "outro": [
      "병이 낫는다. 혼인에는 자격이 필요하다고 한다."
    ],
    "duration": 200,
    "hp": 5.3,
    "atk": 2.5,
    "base": 16,
    "grow": 0.42,
    "cap": 125,
    "waves": [
      {
        "t": 0,
        "types": [
          "imp",
          "hound",
          "wraith"
        ]
      },
      {
        "t": 80,
        "types": [
          "hound",
          "wraith",
          "ogre",
          "imp"
        ]
      },
      {
        "t": 150,
        "types": [
          "ogre",
          "hound",
          "wraith"
        ]
      }
    ],
    "elites": [
      {
        "t": 60,
        "type": "serpent"
      },
      {
        "t": 130,
        "type": "serpent"
      }
    ],
    "bosses": [
      "b_ogre",
      "b_ogre"
    ],
    "exp": 840,
    "gold": 140,
    "tint": "rgba(110,100,50,0.22)"
  },
  "7": {
    "title": "자격에는 숫자가 있다",
    "place": "백호굴",
    "intro": [
      "자격에는 백호굴의 대왕호가 들어 있다.",
      "훈련 장로가 기다린다."
    ],
    "outro": [
      "자격을 받는다. 혼인은 아직 정하지 않는다."
    ],
    "duration": 210,
    "hp": 6.8,
    "atk": 2.9,
    "base": 17,
    "grow": 0.44,
    "cap": 135,
    "waves": [
      {
        "t": 0,
        "types": [
          "hound",
          "hound",
          "imp"
        ]
      },
      {
        "t": 70,
        "types": [
          "hound",
          "wraith",
          "ogre"
        ]
      },
      {
        "t": 150,
        "types": [
          "hound",
          "ogre",
          "wraith",
          "serpent"
        ]
      }
    ],
    "elites": [
      {
        "t": 70,
        "type": "serpent"
      },
      {
        "t": 140,
        "type": "serpent"
      }
    ],
    "bosses": [
      "daewangho"
    ],
    "exp": 1040,
    "gold": 160,
    "tint": "rgba(150,150,150,0.18)"
  },
  "8": {
    "title": "석상 너머가 아래의 문이다",
    "place": "창성 마문",
    "intro": [
      "막혀 있던 갑룡수를 넘는다.",
      "증표와 자격이 둘 다 있어야 마문이 열린다. 수호마장이 석상을 지킨다."
    ],
    "outro": [
      "적살마는 땅 아래로 인도하겠다고 말한다."
    ],
    "duration": 220,
    "hp": 7.2,
    "atk": 3.1,
    "base": 18,
    "grow": 0.46,
    "cap": 145,
    "waves": [
      {
        "t": 0,
        "types": [
          "imp",
          "hound",
          "wraith"
        ]
      },
      {
        "t": 80,
        "types": [
          "wraith",
          "ogre",
          "hound"
        ]
      },
      {
        "t": 160,
        "types": [
          "ogre",
          "wraith",
          "serpent",
          "hound"
        ]
      }
    ],
    "elites": [
      {
        "t": 75,
        "type": "gapryong"
      },
      {
        "t": 160,
        "type": "suho"
      }
    ],
    "bosses": [
      "jeoksal"
    ],
    "exp": 1260,
    "gold": 190,
    "tint": "rgba(140,60,60,0.2)"
  },
  "9": {
    "title": "눈은 둘로 나뉘어 있다",
    "place": "마루굴",
    "intro": [
      "결계 아래다. 흑천마존은 봉인 직전에 능력을 둘로 나누었다.",
      "서쪽의 서곡마군, 동쪽의 동악마군. 둘 다 그의 눈을 받았다."
    ],
    "outro": [
      "두 마군이 없어지자 주술이 약해진다."
    ],
    "duration": 230,
    "hp": 8.3,
    "atk": 3.4,
    "base": 19,
    "grow": 0.48,
    "cap": 155,
    "waves": [
      {
        "t": 0,
        "types": [
          "wraith",
          "imp",
          "hound"
        ]
      },
      {
        "t": 80,
        "types": [
          "wraith",
          "ogre",
          "hound"
        ]
      },
      {
        "t": 160,
        "types": [
          "ogre",
          "serpent",
          "wraith",
          "hound"
        ]
      }
    ],
    "elites": [
      {
        "t": 70,
        "type": "serpent"
      },
      {
        "t": 140,
        "type": "serpent"
      }
    ],
    "bosses": [
      "seogok",
      "dongak"
    ],
    "exp": 1500,
    "gold": 220,
    "tint": "rgba(90,50,130,0.24)"
  },
  "10": {
    "title": "조각과 진검이 맞선다",
    "place": "암맥굴",
    "intro": [
      "흑천성에서 주문으로 한천검을 얻었다. 흑천마존은 성 안에 없다.",
      "수정 열쇠로 남쪽 통로, 암맥굴이 열린다."
    ],
    "outro": [
      "싸움이 끝났다.",
      "그 다음은 적혀 있지 않다."
    ],
    "duration": 240,
    "hp": 10,
    "atk": 3.8,
    "base": 20,
    "grow": 0.5,
    "cap": 165,
    "waves": [
      {
        "t": 0,
        "types": [
          "wraith",
          "hound",
          "imp"
        ]
      },
      {
        "t": 80,
        "types": [
          "ogre",
          "wraith",
          "hound"
        ]
      },
      {
        "t": 160,
        "types": [
          "ogre",
          "serpent",
          "wraith",
          "hound"
        ]
      }
    ],
    "elites": [
      {
        "t": 70,
        "type": "serpent"
      },
      {
        "t": 150,
        "type": "serpent"
      }
    ],
    "bosses": [
      "heukcheon"
    ],
    "exp": 2000,
    "gold": 300,
    "tint": "rgba(30,30,70,0.3)"
  }
};

export const ITEM_BASES: ItemBase[] = [
  {
    "id": "mugu",
    "slot": "weapon",
    "name": "무구",
    "group": "민병",
    "atk": 3,
    "atkPer": 2,
    "def": 0,
    "defPer": 0,
    "options": 0
  },
  {
    "id": "beopgu",
    "slot": "weapon",
    "name": "법구",
    "group": "민병",
    "atk": 3,
    "atkPer": 2,
    "def": 0,
    "defPer": 0,
    "options": 0
  },
  {
    "id": "dopo",
    "slot": "armor",
    "name": "도포",
    "group": "민병",
    "atk": 0,
    "atkPer": 0,
    "def": 2,
    "defPer": 1.5,
    "options": 0
  },
  {
    "id": "gapju",
    "slot": "armor",
    "name": "갑주",
    "group": "민병",
    "atk": 0,
    "atkPer": 0,
    "def": 2,
    "defPer": 1.5,
    "options": 0
  },
  {
    "id": "bujeok",
    "slot": "charm",
    "name": "부적",
    "group": "민병",
    "atk": 0,
    "atkPer": 0,
    "def": 0,
    "defPer": 0,
    "options": 1
  },
  {
    "id": "yeomju",
    "slot": "charm",
    "name": "염주",
    "group": "민병",
    "atk": 0,
    "atkPer": 0,
    "def": 0,
    "defPer": 0,
    "options": 1
  }
];

export const RARITIES: Rarity[] = [
  {
    "name": "없음",
    "prefix": "",
    "chance": 0.6,
    "power": 1,
    "options": 0,
    "color": "#dddddd"
  },
  {
    "name": "정련된 것",
    "prefix": "정련된 ",
    "chance": 0.27,
    "power": 1.35,
    "options": 1,
    "color": "#6fb7ff"
  },
  {
    "name": "신령한 것",
    "prefix": "신령한 ",
    "chance": 0.1,
    "power": 1.7,
    "options": 2,
    "color": "#c98bff"
  },
  {
    "name": "전설의 것",
    "prefix": "전설의 ",
    "chance": 0.03,
    "power": 2.05,
    "options": 3,
    "color": "#ffb347"
  }
];
