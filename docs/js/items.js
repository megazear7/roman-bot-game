import M from './asset-manifest.js';

export const ITEMS = {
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
    description: 'Shields the second-to-last heart alongside Bronze Armor, or the last heart on its own. It returns on checkpoint restart and costs five coins to repair in Alexandria.',
    sprite: M.equipment['pyramid-armor'],
  },
  'lorica-x-fretensis': {
    name: 'Lorica of Legio X Fretensis',
    description: 'Shields one additional heart. The shield returns on checkpoint restart and costs five coins to repair in Alexandria.',
    sprite: M.equipment['lorica-x-fretensis'],
  },
  armor: {
    name: 'Bronze Armor',
    description: 'The shield absorbs one point of damage when your last heart is threatened. It returns when you respawn or pay the Alexandria merchant to repair it.',
    sprite: M.equipment['armor-pickup'],
  },
};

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
