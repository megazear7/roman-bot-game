import M from './asset-manifest.js';

function ability(id, name, description, duration, recharge, text, price) {
  return {
    name, description, duration, recharge, price,
    icon: M.equipment[`ability-${id}`],
    story: { id: `ability-${id}-learned`, title: name, text, awardsAbility: id, onTalk: true },
  };
}

export const ABILITIES = {
  bow: ability('bow', 'Bow & Arrow', 'Aim at the nearest visible enemy or fire straight ahead. Merchants sell arrows for 5 coins each.', 0, 5,
    'You find a leather bow case tucked between the stones. The patrol that left it is long gone. You take the bow and ten arrows. Merchants sell replacements for five coins each.'),
  dash: ability('dash', 'Spectral Dash', 'Burst forward on the ground or in midair. Start holding before you jump.', .2, 8,
    'A helmet gleams beneath the eagle of the lost legion. When you lift it, you hear the footfalls of a thousand men. For a heartbeat, you can run on air.'),
  ward: ability('ward', 'Ward of the Sibyl', 'Become invincible for 20 seconds.', 20, 90,
    'In the innermost cave at Cumae, the Sibyl spoke a verse and had you repeat it. When you recite it, a golden light turns harm aside. A fall still sends you back to safe ground.'),
  draught: ability('draught', 'Healing Draught', 'Restore one heart.', 0, 60,
    'An Alexandrian merchant taught you to prepare a restorative draught. Take a sip when wounded, then give the next dose time to steep.', 20),
  'fleet-foot': ability('fleet-foot', 'Fleet Foot', 'Run 35% faster for 15 seconds.', 15, 45,
    'The Alexandrian merchant learned a runner’s breathing drill from a courier. You practised it at the stall until you could hold the pace for a short sprint.', 30),
  standard: ability('standard', 'Legion Standard', 'Double sword and stomp damage for 12 seconds.', 12, 60,
    'You recovered a lost standard at Hadrian’s Wall. The grateful signifer showed you the rally he used to steady his cohort. Call it to strike with twice your usual force.'),
};

export const ITEMS = {
  'barbed-arrow': {
    name: 'Barbed Arrow',
    description: 'Your arrows now deal two damage. Each shot still uses one arrow from your quiver.',
    draw: drawBarbedArrow,
  },
  'spectral-helm': {
    name: ABILITIES.dash.name,
    description: ABILITIES.dash.description,
    sprite: ABILITIES.dash.icon,
  },
  'bow-kit': {
    name: ABILITIES.bow.name,
    description: ABILITIES.bow.description,
    sprite: ABILITIES.bow.icon,
  },
  'gilded-lorica': {
    name: 'Gilded Lorica',
    description: 'Shields all three heart slots on its own. Repair each broken shield for five coins at the Fabrica or in Alexandria.',
    sprite: M.equipment['gilded-lorica'],
  },
  'iron-ore': {
    name: 'Hercynian Iron Ore',
    description: 'Iron ore from the lower Hercynian mine. The master smith at Augusta Treverorum can work it into armor.',
    sprite: M.equipment['iron-ore'],
  },
  'legion-standard': {
    name: 'Lost Legion Standard',
    description: 'Return this standard to the signifer at Hadrian’s Wall.',
    sprite: M.equipment['legion-standard'],
  },
  rudis: {
    name: 'Rudis',
    description: 'The wooden sword of freedom awarded after the games at Augusta Emerita. You carry it as proof of your release.',
    sprite: M.equipment.rudis,
  },
  'holy-grail': {
    name: 'Holy Grail',
    description: 'A golden chalice from the Abyss Crypts. A Roman general on the coast of Gaul seeks it.',
    draw: drawChalice,
  },
  'magic-sword': {
    name: 'Magic Sword',
    description: 'The glowing Barrow Blade replaces your gladius and deals two damage with each sword strike.',
    sprite: M.equipment['magic-sword'],
  },
  'pyramid-armor': {
    name: 'Egyptian Armor',
    description: 'Shields the second-to-last heart alongside Bronze Armor, or the last heart on its own. The shield returns after a game-over restart and costs five coins to repair at a merchant.',
    sprite: M.equipment['pyramid-armor'],
  },
  'lorica-x-fretensis': {
    name: 'Lorica of Legio X Fretensis',
    description: 'Shields one additional heart. The shield returns after a game-over restart and costs five coins to repair at a merchant.',
    sprite: M.equipment['lorica-x-fretensis'],
  },
  armor: {
    name: 'Bronze Armor',
    description: 'The shield absorbs one point of damage when your last heart is threatened. It returns when you respawn after game over or pay a merchant to repair it.',
    sprite: M.equipment['armor-pickup'],
  },
};

function drawBarbedArrow(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 4);
  ctx.scale(size / 48, size / 48);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#371b15';
  ctx.lineWidth = 2;
  for (const [color, points] of [
    ['#ecb352', [[-25, -2], [14, -2], [14, 2], [-25, 2]]],
    ['#ba3931', [[-30, -8], [-18, -8], [-11, 0], [-18, 8], [-30, 8], [-24, 0]]],
    ['#8edddc', [[5, -12], [30, 0], [5, 12], [11, 0]]],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [px, py] of points) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#fff4bd';
  ctx.beginPath();
  ctx.moveTo(10, -8);
  ctx.lineTo(25, 0);
  ctx.lineTo(13, -1);
  ctx.fill();
  ctx.restore();
}

function drawChalice(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 48, size / 48);
  const gold = ctx.createLinearGradient(-18, 0, 18, 0);
  gold.addColorStop(0, '#bb681a');
  gold.addColorStop(.38, '#fff3ae');
  gold.addColorStop(.66, '#ffc954');
  gold.addColorStop(1, '#bf721e');
  ctx.fillStyle = gold;
  ctx.strokeStyle = '#6d3919';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-18, -15);
  ctx.quadraticCurveTo(-17, -1, -5, 4);
  ctx.lineTo(-4, 13);
  ctx.quadraticCurveTo(-13, 14, -14, 19);
  ctx.lineTo(14, 19);
  ctx.quadraticCurveTo(13, 14, 4, 13);
  ctx.lineTo(5, 4);
  ctx.quadraticCurveTo(17, -1, 18, -15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -15, 18, 4.5, 0, 0, 2 * Math.PI);
  ctx.fillStyle = '#96501d';
  ctx.fill();
  ctx.strokeStyle = '#ffe699';
  ctx.stroke();
  ctx.fillStyle = '#972c35';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(3, -2);
  ctx.lineTo(0, 2);
  ctx.lineTo(-3, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
