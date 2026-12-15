import * as T from 'three';
import type { EnemyId } from './config.ts';
import type { RegionalId } from './invasions.ts';
import { Kit, ball, box, cone, cyl } from './kit.ts';

// The model faces +Z. Use the same hinge for all parts of a moving leg,
// sleeve or frond so they remain connected during the whole stride.
type Swing = (y: number, z: number, angle: number, color: number, ...parts: T.BufferGeometry[]) => void;
export const gestures = {
  march: 0, guard: 1, blade: 2, pike: 3, wheel: 4, sling: 5, stone: 6, cloth: 7, plume: 8, fist: 9,
  boot: 10, leg: 11, paw: 12, claw: 13, snout: 14, tail: 15, flame: 16, frond: 17, rider: 18,
} as const;
export type Piece = (role: keyof typeof gestures, y: number, z: number, swing: number, color: number | 'livery', ...parts: T.BufferGeometry[]) => void;
type Sculpt = (k: Kit, swing: Swing, color: number, piece: Piece) => void;
const sides = [-1, 1];
const ink = 0x261e33, white = 0xf2fbff, ice = 0x83eeff, cobalt = 0x2450a1;
const gold = 0xffbf39, fire = 0xff5a19, coal = 0x473245, sun = 0xffe57c;
const teal = 0x068c91, bark = 0x673826, moss = 0x36824c, lime = 0xbeda41;
const gem = (r: number) => new T.OctahedronGeometry(r);

function eyes(k: Kit, y: number, z: number, color: number, spacing = .14, size = .13) {
  for (const s of sides)
    k.add(color,box(size,size*1.12,.085).rotateZ(s*.16).translate(s*spacing,y,z));
}

function feet(piece: Piece, spread = .19, color = ink, width = .25) {
  for (const s of sides) {
    const x = s*spread;
    piece('leg',.42,0,s,color,box(width*.81,.32,width*.84).translate(x,.27,0));
    piece('boot',.42,0,s,color,box(width,.175,width*1.33).translate(x,.119,.047));
    piece('boot',.42,0,s,ink,box(width*1.02,.064,width*1.38).translate(x,.036,.053));
  }
}

function paws(piece: Piece, color: number, spread = .22) {
  // Diagonal pairs land together. The shoulder stays at the body while
  // the paw on the ground tracks backward at the speed of the road.
  for (const s of sides) for (const z of [-.447,.447]) {
    const phase = s*Math.sign(z);
    const x = s*(spread + .043*Math.sign(z));
    piece('leg',.54,z,phase,color,cyl(.14,.088,.43,5).translate(x,.335,z));
    piece('paw',.54,z,phase,color,box(.195,.165,.24).translate(x,.092,z+.035));
  }
}

function cloak(k: Kit, swing: Swing, cloth: number, piece: Piece) {
  feet(piece);
  k.add(cloth,cyl(.29,.47,.72,8).translate(0,.67,0));
  swing(.91,-.22,.14,cloth,box(.75,.72,.12).rotateX(.48).translate(0,.63,-.39));
  for (const s of sides) {
    piece('fist',.92,0,-s*.68,cloth,cyl(.15,.19,.44,6).translate(.42*s,.72,.02));
    piece('fist',.92,0,-s*.68,ink,ball(.16).translate(.42*s,.49,.11));
  }
}

function crystal(k: Kit, x: number, y: number, z: number, h: number, angle: number) {
  const at = (piece: T.BufferGeometry, offset: number) =>
    piece.translate(0,offset,0).rotateZ(angle).translate(x,y,z);
  k.add(0x43befc,at(cyl(.19,.12,h*.68,5),h*.34));
  k.add(ice,at(cone(.19,h*.32,5),h*.84));
}

// North. A small, round hood, a long white tail and two towering banks
// of crystal keep the three silhouettes distinct from the rear.
const walker: Sculpt = (k,swing,cloth,piece) => {
  cloak(k,swing,cobalt,piece);
  k.add(cloth,ball(.55).translate(0,1.3,0));
  k.add(white,cyl(.5,.46,.17,9).translate(0,.96,0),ball(.17).translate(0,1.81,-.09));
  k.add(ink,ball(.39).scale(1,.76,.5).translate(0,1.28,.34));
  eyes(k,1.29,.51,ice);
  // A single broad snow stripe catches the light over the hood.
  k.add(ice,cyl(.44,.52,.16,8).translate(0,1.49,0));
  for (const s of sides) {
    k.add(0x68cce8,gem(.22).translate(s*.45,.89,0));
    k.add(white,box(.113,.48,.075).rotateZ(s*.48).translate(.315*s,1.316,.33));
  }
  k.add(cobalt,gem(.172).translate(0,1.555,.439));
  k.add(white,gem(.105).translate(0,1.558,.531));
  swing(.91,-.22,.14,white,gem(.136).scale(1,1.42,.4).rotateX(.48).translate(0,.68,-.45));
};

const wolf: Sculpt = (k,_swing,coat,piece) => {
  paws(piece,cobalt);
  k.add(coat,ball(.46).scale(.86,.98,1.68).translate(0,.64,-.1));
  piece('snout',.77,.36,.08,white,ball(.49).translate(0,.98,.48),ball(.29).scale(1,.74,1.36).translate(0,.86,.85));
  piece('snout',.77,.36,.08,ink,ball(.135).translate(0,.92,1.17),box(.299,.066,.32).translate(0,.746,.99));
  k.add(cobalt,cyl(.476,.45,.148,8).rotateX(-.72).translate(0,.791,.361));
  k.add(ice,gem(.16).translate(0,.545,.696));
  for (const s of sides) {
    piece('snout',.77,.36,.08,ink,box(.105,.112,.085).rotateZ(s*.16).translate(s*.2,1.06,.917));
    piece('snout',.77,.36,.08,cobalt,cone(.21,.55,4).rotateZ(-s*.26).translate(s*.32,1.37,.42));
    piece('snout',.77,.36,.08,ice,cone(.21,.56,5).rotateX(-1.52).translate(s*.36,.91,.19));
    piece('snout',.77,.36,.08,white,cone(.22,.66,5).rotateX(-.94).translate(s*.22,1.13,.09));
  }
  piece('tail',.67,-.5,.23,white,cyl(.29,.12,.79,6).rotateX(-1.16).translate(0,.82,-.87));
  piece('tail',.67,-.5,.23,coat,cone(.29,.51,6).rotateX(-1.16).translate(0,1.08,-1.46));
};

const golem: Sculpt = (k,swing,stone,piece) => {
  feet(piece,.26,cobalt,.38);
  k.add(stone,cyl(.59,.4,.73,6).translate(0,.72,0),box(.77,.58,.66).translate(0,1.27,0));
  k.add(cobalt,box(.78,.21,.7).translate(0,1.29,0));
  eyes(k,1.29,.36,ice,.18,.125);
  k.add(white,box(.81,.13,.71).translate(0,1.56,0));
  k.add(ice,gem(.24).translate(0,.85,.47));
  for (const s of sides) {
    k.add(0x518bdd,ball(.33).translate(.55*s,.97,0));
    crystal(k,.48*s,1.11,-.14,.79,-.34*s);
    crystal(k,.71*s,.97,.03,.57,-.74*s);
    piece('fist',.97,0,-s*.55,cobalt,cyl(.16,.2,.52,5).translate(s*.68,.74,0));
    piece('fist',.97,0,-s*.55,stone,box(.49,.5,.57).rotateZ(s*.14).translate(s*.7,.45,.1));
    piece('fist',.97,0,-s*.55,ice,box(.51,.1,.59).translate(s*.7,.57,.1));
  }
};

const frostKing: Sculpt = (k,swing,cloth,piece) => {
  cloak(k,swing,cloth,piece);
  k.add(cobalt,cyl(.47,.72,.7,9).translate(0,.58,-.11),ball(.5).translate(0,1.25,0));
  k.add(white,cyl(.71,.62,.19,10).translate(0,.96,0),
    cone(.32,.55,5).rotateX(2.88).translate(0,.93,.43));
  k.add(ink,box(.61,.28,.16).translate(0,1.29,.36));
  eyes(k,1.3,.46,ice);
  k.add(gold,cyl(.53,.46,.18,8).translate(0,1.53,0));
  for (let j=0;j<7;j++) {
    const a = j*Math.PI*2/7;
    crystal(k,.42*Math.sin(a),1.58,.42*Math.cos(a),j===0 ? .62 : .46,-.24*Math.sin(a));
  }
  for (const s of sides) {
    k.add(white,ball(.27).translate(s*.56,.95,0));
    crystal(k,s*.53,1,-.04,.7,-s*.92);
    piece('fist',.96,0,.42*s,ice,gem(.23).translate(s*.72,.63,.25));
  }
};

// East. Use the orange underlayer in gaps between cooled basalt plates.
const emberling: Sculpt = (k,swing,flame,piece) => {
  feet(piece,.17,coal);
  k.add(flame,ball(.54).translate(0,.75,0));
  k.add(ink,ball(.39).scale(1,.8,.5).translate(0,.73,.37));
  eyes(k,.74,.55,sun);
  piece('flame',.94,0,.17,flame,cone(.43,.95,6).rotateX(-.35).translate(0,1.25,-.09));
  piece('flame',.94,0,.17,sun,cone(.23,.59,5).translate(.05,1.31,.2));
  k.add(coal,cyl(.39,.34,.15,7).translate(0,.379,0));
  for (const s of sides) {
    piece('fist',.91,0,-.89*s,coal,ball(.16).translate(.48*s,.66,.04));
    piece('flame',.94,0,.24*s,sun,gem(.105).scale(.58,1.72,.62).translate(s*.328,1.405,-.14));
  }
};

const magma: Sculpt = (k,swing,lava,piece) => {
  feet(piece,.26,ink,.37);
  k.add(lava,ball(.61).translate(0,.83,0));
  k.add(coal,cyl(.5,.46,.36,7).translate(0,.51,0),ball(.44).translate(0,1.26,.1));
  k.add(fire,cyl(.27,.38,.12,7).translate(0,1.56,.1));
  k.add(sun,cyl(.18,.18,.06,7).translate(0,1.63,.1));
  eyes(k,1.3,.49,sun);
  for (const s of sides) {
    k.add(ink,ball(.36).translate(s*.54,1,-.06),ball(.27).translate(s*.28,.87,.39));
    k.add(0x713f49,cyl(.23,.33,.22,6).translate(s*.54,1.22,-.06));
    piece('fist',.98,0,-.68*s,fire,cyl(.17,.23,.62,6).translate(.64*s,.72,0));
    piece('fist',.98,0,-.68*s,coal,ball(.33).translate(.7*s,.43,.11));
    piece('fist',.98,0,-.68*s,sun,gem(.13).translate(.7*s,.43,.39));
    k.add(fire,gem(.151).scale(.82,1.4,1).rotateZ(-s*.18).translate(s*.54,1.34,-.05));
  }
};

// A mountain sheep with curled gold horns, red wool and charcoal hooves.
const ram: Sculpt = (k,_swing,wool,piece) => {
  paws(piece,ink,.29);
  k.add(wool,ball(.56).scale(1,1,1.45).translate(0,.76,-.17));
  const head = (color: number, ...parts: T.BufferGeometry[]) => piece('snout',.81,.24,.049,color,...parts);
  head(coal,ball(.5).translate(0,.89,.56),ball(.29).translate(0,.7,.89));
  for (const s of sides) {
    k.add(fire,ball(.32).translate(s*.38,.87,-.35));
    k.add(wool,ball(.36).translate(s*.31,1.04,.01));
    head(gold,new T.TorusGeometry(.31,.12,5,10,5.13)
      .rotateZ(-.79).rotateY(Math.PI/2).translate(s*.48,1.08,.54));
    head(sun,cone(.13,.32,5).rotateZ(-1.22*s).translate(s*.59,.91,.3),
      box(.11,.123,.085).rotateZ(s*.16).translate(.2*s,.97,.99));
  }
  head(fire,gem(.18).scale(.7,1,.85).translate(0,1.25,.82));
};

const ashKing: Sculpt = (k,swing,cloth,piece) => {
  cloak(k,swing,cloth,piece);
  k.add(ink,cyl(.43,.68,.64,7).translate(0,.63,-.08),cyl(.46,.39,.67,6).translate(0,1.28,0));
  k.add(fire,cyl(.43,.47,.13,6).translate(0,1.57,0),gem(.21).translate(0,.82,.44));
  eyes(k,1.27,.42,sun);
  k.add(gold,cyl(.41,.47,.1,7).translate(0,1.45,0));
  for (const s of sides) {
    k.add(coal,ball(.33).translate(s*.59,.95,0),cyl(.13,.21,.5,5).rotateZ(-s*.95).translate(.55*s,1.51,0));
    k.add(gold,cone(.14,.54,5).rotateZ(.15*s).translate(.73*s,1.88,0));
    k.add(fire,cone(.21,.48,5).rotateZ(-s*.57).translate(s*.68,1.24,0));
    piece('fist',.95,0,-.65*s,fire,gem(.22).translate(s*.64,.5,.15));
  }
  piece('flame',1.55,0,.12,fire,cone(.35,.69,6).rotateX(-.2).translate(0,1.83,-.04));
  piece('flame',1.55,0,.12,sun,cone(.18,.49,5).translate(0,1.81,.15));
};

// South. Long scarves, turquoise inlays and wide gold silhouettes.
const sandrunner: Sculpt = (k,swing,cloth,piece) => {
  cloak(k,swing,cloth,piece);
  k.add(ink,ball(.41).translate(0,1.21,0));
  k.add(white,cyl(.38,.48,.23,8).rotateZ(.15).translate(0,1.44,0),
    cyl(.33,.37,.15,8).rotateZ(-.08).translate(0,1.59,0));
  k.add(teal,cyl(.44,.4,.28,7).translate(0,1.03,0));
  k.add(gold,gem(.15).translate(0,1.43,.45));
  k.add(gold,cyl(.382,.4,.081,8).translate(0,.67,0));
  piece('fist',.92,0,.68,gold,box(.29,.083,.071).translate(-.45,.575,.166));
  piece('fist',.92,0,.68,white,cone(.096,.568,4).rotateX(.551).translate(-.45,.788,.292));
  eyes(k,1.25,.38,sun,.145,.1);
  for (const s of sides)
    piece('cloth',1.1,-.32,.2*s,teal,box(.23,.09,1+s*.18).rotateZ(.19*s).rotateY(-.34*s).translate(s*.27,1.04,-.74));
};

const beetle: Sculpt = (k,_swing,shell,piece) => {
  k.add(ink,ball(.59).scale(1,.81,1.44).translate(0,.51,-.12));
  k.add(teal,ball(.4).translate(0,.54,.59),ball(.57).scale(1,.91,1.27).translate(0,.72,-.16));
  k.add(gold,cyl(.38,.46,.13,7).translate(0,1.06,-.14),
    cone(.12,.6,5).rotateX(.35).translate(0,.87,.85));
  k.add(ice,gem(.23).scale(1,.71,1).translate(0,1.15,-.14));
  eyes(k,.61,.93,sun,.16,.1);
  for (const s of sides) {
    k.add(shell,ball(.41).scale(.71,.95,1.7).translate(.41*s,.65,-.17));
    k.add(gold,box(.094,.092,.693).rotateY(-s*.32).translate(.438*s,1.016,-.181));
    k.add(teal,gem(.093).translate(.522*s,.985,-.449));
    for (const z of [-.46,0,.46])
      piece('claw',.48,z,s*(z===0 ? -1 : 1),bark,
        box(.14,.65,.16).rotateZ(s*.78).translate(s*.64,.27,z),
        cone(.125,.25,5).rotateX(2.33).translate(s*.83,.109,z+.035));
  }
};

// A rider on a long-eared desert drake. Mirages use the same pose but
// lose the dark outlines, saddle trim and warm colours of the real rider.
function mounted(echo: boolean): Sculpt {
  return (k,_swing,cloth,piece) => {
    const sand = echo ? 0xb7edfa : 0xe79548, shade = echo ? 0x65a9cc : ink;
    const scarf = echo ? white : teal;
    paws(piece,shade,.23);
    const head = (color: number, ...parts: T.BufferGeometry[]) => piece('snout',.75,.44,.06,color,...parts);
    const rider = (color: number, ...parts: T.BufferGeometry[]) => piece('rider',.984,-.15,.08,color,...parts);
    k.add(sand,ball(.44).scale(1,1,1.69).translate(0,.62,0));
    head(sand,ball(.36).translate(0,.97,.66));
    head(echo ? white : 0xffdb94,ball(.24).scale(1.11,.74,1.2).translate(0,.84,.93));
    for (const s of sides) {
      head(sand,cone(.12,.51,5).rotateX(-.54).rotateZ(-s*.39).translate(s*.22,1.35,.57));
      head(shade,box(.082,.092,.085).rotateZ(s*.16).translate(s*.15,1.04,.968));
      k.add(scarf,box(.21,.44,.39).translate(s*.39,.89,-.14));
      rider(white,box(.085,.095,.085).rotateZ(s*.16).translate(s*.123,1.52,.17));
    }
    piece('tail',.7,-.5,.23,sand,cone(.21,.96,5).rotateX(-1.31).translate(0,.74,-.91));
    rider(cloth,cyl(.23,.32,.46,7).translate(0,1.16,-.15),
      cyl(.29,.38,.23,8).translate(0,1.73,-.14));
    rider(shade,ball(.32).translate(0,1.5,-.12));
    rider(scarf,cyl(.34,.32,.15,7).translate(0,1.36,-.12));
    piece('cloth',1.26,-.31,.2,scarf,box(.3,.1,.91).rotateX(.17).translate(0,1.39,-.74));
    if (!echo) rider(gold,gem(.13).translate(0,1.73,.17),cyl(.29,.29,.08,8).translate(0,1.14,-.14));
  };
}

const pharaoh: Sculpt = (k,swing,cloth,piece) => {
  cloak(k,swing,0x14708a,piece);
  k.add(cloth,cyl(.36,.59,.58,7).translate(0,.5,0),cyl(.58,.44,.2).translate(0,.92,0));
  k.add(ink,cyl(.43,.34,.61).translate(0,1.28,0));
  eyes(k,1.28,.375,sun,.15,.115);
  k.add(gold,cyl(.47,.51,.15).translate(0,1.53,0),gem(.21).translate(0,1.12,.39));
  for (const s of sides) {
    const wrap = (part: T.BufferGeometry, y: number) =>
      part.translate(0,y,0).rotateZ(-s*.32).translate(s*.47,.88,-.04);
    k.add(0x174889,wrap(cyl(.24,.15,.83,6),.42));
    for (const y of [.12,.38,.64]) k.add(gold,wrap(cyl(.18+y*.11,.17+y*.11,.11,6),y));
    k.add(cloth,ball(.24).translate(s*.49,.86,0));
  }
  k.add(teal,cyl(.34,.53,.21).translate(0,1.68,0),gem(.15).translate(0,1.53,.47));
  k.add(gold,cyl(.3,.3,.16,12).rotateX(1.27).translate(0,1.92,0));
  k.add(sun,cyl(.21,.21,.16,12).rotateX(1.27).translate(0,1.94,.05));
};

// West. The sprout's two leaves mark the seedpod's offspring. The shaman
// carries the only bright pink cap in the group.
const sprout: Sculpt = (k,_swing,skin,piece) => {
  feet(piece,.18,bark,.24);
  k.add(skin,ball(.52).scale(1,1.1,1).translate(0,.78,0));
  k.add(0x193936,ball(.37).scale(1,.81,.45).translate(0,.79,.39));
  eyes(k,.82,.53,sun);
  k.add(moss,cyl(.083,.07,.3,5).translate(0,1.32,0));
  for (const s of sides) {
    piece('frond',1.4,0,.36*s,s<0 ? 0x4cc04e : lime,gem(.55).scale(1,.29,.57).rotateZ(.44*s).translate(.41*s,1.58,0));
    piece('fist',.84,0,-s*.7,moss,ball(.14).translate(s*.48,.67,0));
  }
};

const seedpod: Sculpt = (k,_swing,husk,piece) => {
  feet(piece,.21,bark,.28);
  k.add(0xe8832e,ball(.59).scale(1,1.22,1).translate(0,.9,0));
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    k.add(i%2 ? husk : moss,ball(.32).scale(.98,1.83,.72).translate(0,.83,.43).rotateY(a));
    k.add(lime,gem(.35).scale(.64,1,.44).rotateX(-.51).translate(0,1.38,.31).rotateY(a));
  }
  k.add(gold,ball(.27).translate(0,1.55,0));
  k.add(ink,ball(.35).scale(1,.69,.42).translate(0,.95,.58));
  eyes(k,.98,.7,sun);
};

const shaman: Sculpt = (k,swing,cloth,piece) => {
  cloak(k,swing,cloth,piece);
  k.add(0xffda93,cyl(.29,.39,.45,7).translate(0,1.19,0));
  eyes(k,1.17,.325,ink,.128,.105);
  k.add(white,cyl(.71,.61,.14,10).translate(0,1.41,0));
  k.add(0xe53d65,cyl(.36,.76,.34,10).translate(0,1.63,0),
    cone(.37,.15,10).translate(0,1.87,0));
  for (let i=0;i<6;i++)
    k.add(0xffe6cd,ball(.12).scale(1.2,.53,1).rotateX(.66).translate(0,1.66,.53).rotateY(i*Math.PI/3));
  for (const s of sides) k.add(lime,gem(.28).scale(.81,1,.5).rotateZ(-s*.61).translate(s*.31,.88,.32));
  k.add(sun,gem(.18).translate(0,.79,.39));
  piece('fist',.92,0,.68,bark,cyl(.053,.043,1.035,5).rotateX(.226).translate(-.573,.625,.15));
  piece('fist',.92,0,.68,gold,cyl(.14,.091,.12,6).translate(-.573,1.119,.263));
  piece('fist',.92,0,.68,lime,gem(.138).translate(-.573,1.242,.265));
};

const treant: Sculpt = (k,swing,leaves,piece) => {
  feet(piece,.26,bark,.39);
  k.add(bark,cyl(.49,.62,.89,8).translate(0,.71,0),
    cyl(.56,.45,.59,7).translate(0,1.21,0));
  k.add(0x392532,box(.75,.25,.18).translate(0,1.12,.41));
  eyes(k,1.13,.51,sun,.2,.145);
  for (const s of sides) {
    k.add(0xa35c2d,box(.43,.13,.25).rotateZ(s*.28).translate(s*.21,1.26,.44),
      cyl(.09,.17,.87,6).rotateZ(-s*.73).translate(s*.6,1.48,-.11));
    k.add(moss,ball(.33).translate(s*.56,1,0));
    piece('fist',1,0,-s*.46,bark,cyl(.17,.25,.59,6).translate(.7*s,.77,0));
    piece('fist',1,0,-s*.46,0x904927,ball(.28).translate(.75*s,.46,.11));
    piece('fist',1,0,-s*.46,leaves,ball(.2).translate(.84*s,.62,.1));
    k.add(leaves,new T.DodecahedronGeometry(.41).translate(s*.52,1.65,-.08));
    k.add(lime,gem(.35).scale(.62,1,.52).rotateZ(-s*.53).translate(.17*s,.77,.49));
  }
  k.add(0x8dc63a,new T.DodecahedronGeometry(.54).scale(1.12,.92,1).translate(0,1.72,.01));
  k.add(0xf05242,ball(.13).translate(.42,1.79,.31),ball(.12).translate(-.32,1.66,.44));
};

// A brass brow, glowing eyes and dark steel separate the marching host
// from the keep's pale defenders. The banners take on the road's colour.
const iron = 0x423958, steel = 0x7f7796, brass = 0xec9547, leather = 0x60343c;
function soldier(pike: boolean): Sculpt {
  return (k, swing, _coat, piece) => {
    feet(piece,.19,ink,.28);
    for (const s of sides) {
      piece('leg',.42,0,s,leather,box(.3,.1,.34).translate(s*.19,.27,.03));
      k.add(iron,ball(.225).translate(s*.41,.97,0));
      k.add(brass,cyl(.18,.23,.085,7).translate(s*.41,1.05,0));
      k.add(steel,box(.16,.23,.27).rotateZ(s*.12).translate(s*.37,1.21,.105));
    }
    piece('cloth',1,-.23,.13,'livery',box(.75,.88,.13).rotateX(.45).translate(0,.63,-.41));
    piece('cloth',1,-.23,.13,brass,box(.76,.08,.14).rotateX(.45).translate(0,.32,-.56));
    piece('march',0,0,0,'livery',cyl(.32,.48,.36,8).translate(0,.49,0));
    k.add(iron,cyl(.42,.33,.46,8).translate(0,.82,0));
    k.add(leather,cyl(.395,.416,.13,8).translate(0,.62,0));
    k.add(gold,gem(.11).translate(0,.62,.39),gem(.095).translate(0,.97,.39));
    k.add(ink,ball(.43).translate(0,1.29,0),box(.57,.24,.21).translate(0,1.27,.32));
    eyes(k,1.28,.43,sun,.145,.106);
    k.add(steel,cyl(.31,.47,.26,9).translate(0,1.535,0));
    k.add(iron,cyl(.15,.33,.13,9).translate(0,1.69,0));
    k.add(brass,cyl(.49,.49,.09,9).translate(0,1.427,0),
      box(.086,.24,.078).translate(0,1.337,.435),cyl(.105,.13,.125,6).translate(0,1.766,0));
    if (pike) {
      piece('plume',1.8,0,-.08,'livery',cone(.16,.61,5).rotateX(-.98).translate(0,1.91,-.22));
    } else {
      // The wide comb is clearly visible from above the marching column.
      piece('plume',1.77,0,-.06,'livery',
        cyl(.13,.13,.19,7).scale(1.95,1,3.1).translate(0,1.86,-.07),
        cone(.21,.49,6).rotateX(-2.16).translate(0,1.75,-.47));
    }

    // Hand, glove and carried object rotate together. The second hand
    // keeps moving after a shield breaks, while the shield itself shrinks.
    const weapon = pike ? 'pike' : 'blade';
    const carry = (color: number | 'livery', ...parts: T.BufferGeometry[]) =>
      piece(weapon,.8,.15,.105,color,...parts);
    k.add(leather,ball(.17).translate(-.49,.83,.072));
    carry(ink,ball(.18).translate(-.52,.78,.29));
    const hand = (g: T.BufferGeometry, dy: number) =>
      g.translate(0,dy,0).rotateX(pike ? .48 : .31).translate(-.52,.78,.29);
    if (pike) {
      carry(leather,hand(cyl(.052,.052,2.01,6),.35));
      carry(brass,hand(cyl(.073,.07,.14,6),1.26),hand(cyl(.067,.068,.11,6),-.645));
      carry('livery',hand(cone(.133,.35,5),1.11));
      carry(0xd9e8f7,hand(gem(.225).scale(.53,1.34,.39),1.55));
      swing(.94,0,-.5,leather,cyl(.13,.14,.36,6).translate(.48,.77,.065));
      swing(.94,0,-.5,ink,ball(.154).translate(.48,.565,.108));
    } else {
      carry(gold,hand(box(.36,.077,.105),.19),hand(gem(.093),-.18));
      carry(0xe3f1ff,hand(cyl(.089,.117,.57,4),.5),hand(cone(.09,.19,4),.874));
      swing(.98,0,-.18,ink,ball(.2).translate(.438,.776,.286));
      const shield = (color: number | 'livery', ...parts: T.BufferGeometry[]) =>
        piece('guard',.8,.47,-.094,color,...parts);
      const disc = (r: number, depth: number, z: number) =>
        cyl(r,r,depth,8).rotateX(Math.PI/2).translate(.368,.8,z);
      shield(ink,disc(.506,.18,.485));
      shield(gold,disc(.482,.09,.587));
      shield('livery',disc(.407,.09,.623));
      shield(brass,box(.078,.71,.05).translate(.368,.8,.679),
        box(.71,.078,.05).translate(.368,.8,.679));
      shield(iron,disc(.218,.08,.7));
      shield(ivoryTrim,gem(.157).translate(.368,.8,.753));
    }
  };
}

const ivoryTrim = 0xffdf99;
// A squat parade cart with a scowling mask, four rolling wheels and an
// oversized stone. Its release pose matches the first frame of the arc.
const catapult: Sculpt = (k, _swing, _colour, piece) => {
  const oak = 0x96513b, light = 0xd1844c;
  k.add(leather,box(1.15,.27,1.93).translate(0,.45,0));
  for (const s of sides) {
    k.add(light,box(.19,.13,2.02).translate(s*.48,.614,0));
    k.add(iron,box(.21,.17,.2).translate(s*.48,.61,.95),
      box(.21,.17,.2).translate(s*.48,.61,-.95));
    k.add(oak,box(.2,.29,.87).translate(.41*s,.816,.14));
    k.add(brass,cyl(.15,.15,.136,8).rotateZ(Math.PI/2).translate(.544*s,.89,.16));
    k.add(ink,box(.23,.1,.145).translate(.45*s,.965,.16));
    for (const z of [-.63,.63]) {
      const wheel = (color: number, ...parts: T.BufferGeometry[]) =>
        piece('wheel',.355,z,0,color,...parts);
      const rim = (r: number, depth: number, x: number) =>
        cyl(r,r,depth,10).rotateZ(Math.PI/2).translate(x*s,.355,z);
      wheel(ink,rim(.362,.214,.655));
      wheel(oak,rim(.294,.224,.659));
      for (let i=0;i<3;i++)
        wheel(light,box(.032,.554,.072).rotateX(i*Math.PI/3).translate(.776*s,.355,z));
      wheel(brass,rim(.117,.08,.81));
    }
    k.add(ink,box(.314,.126,.08).rotateZ(s*.26).translate(.202*s,.532,1.045));
    k.add(sun,box(.194,.067,.046).rotateZ(s*.26).translate(.202*s,.52,1.084));
    k.add(ivoryTrim,cone(.079,.22,4).rotateX(Math.PI).translate(s*.196,.297,1.003));
  }
  piece('march',0,0,0,'livery',box(.765,.308,.11).translate(0,.486,.982),
    box(1.1,.19,.144).translate(0,.605,-.938));
  k.add(iron,box(.1,1.176,.1).translate(.538,1.159,-.863));
  k.add(gold,gem(.113).translate(.538,1.763,-.863));
  piece('cloth',1.508,-.863,.13,'livery',box(.083,.512,.556).rotateX(.11).translate(.538,1.38,-1.124));
  piece('cloth',1.508,-.863,.13,gold,gem(.136).translate(.538,1.372,-1.119));
  const arm = (color: number | 'livery', ...parts: T.BufferGeometry[]) =>
    piece('sling',.89,.16,0,color,...parts);
  arm(oak,box(.173,.171,1.347).rotateX(.22).translate(0,.947,-.104));
  arm(brass,box(.248,.223,.28).rotateX(.22).translate(0,.816,.458));
  arm(iron,cyl(.334,.19,.2,8).translate(0,1.097,-.57));
  arm(brass,cyl(.355,.355,.057,8).translate(0,1.188,-.57));
  piece('stone',.89,.16,0,0x685976,new T.DodecahedronGeometry(.33).translate(0,1.35,-.57));
};

export const regionalRaiders: Partial<Record<EnemyId,Sculpt>> = {
  walker, wolf, golem, frostKing,
  emberling, magma, ram, ashKing,
  sandrunner, beetle, rider: mounted(false), mirage: mounted(true), pharaoh,
  sprout, seedpod, shaman, treant,
  shieldbearer: soldier(false), pikeman: soldier(true), catapult,
} satisfies Record<RegionalId,Sculpt>;
