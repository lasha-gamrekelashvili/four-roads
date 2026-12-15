import * as T from 'three';
import { ball, box, cone, cyl, shape, GOLD, IRON, WOOD, WOOD_DARK, WOOD_LIT } from './kit.ts';

const cloak = 0x123759, hood = 0x117b91, sky = 0x74d9df, ivory = 0xffefc9;
const gem = (r: number) => new T.OctahedronGeometry(r);

// Both crews wear the keep's blue hoods. The plume and the bright border
// of the mantle stay visible from overhead, even when facing away.
export function ranger(level: number, inlay: number, operator = false) {
  const trim = level === 3 ? GOLD : level === 2 ? ivory : sky;
  return shape('ranger-' + level + '-' + inlay + '-' + operator, k => {
    for (const side of [-1,1]) {
      const x = side*.128;
      k.add(IRON, box(.151,.226,.157).translate(x,.21,x*.42));
      k.add(WOOD_DARK, box(.187,.148,.231).translate(x,.072,x*.42+.031));
      k.add(WOOD, box(.185,.053,.19).translate(x,.158,x*.42));
    }
    k.add(cloak, cyl(.18,.262,.39).translate(0,.431,0),
      box(.423,.415,.121).rotateX(.37).translate(0,.504,-.211));
    k.add(trim, cyl(.258,.264,.048).translate(0,.273,0),
      box(.427,.059,.121).rotateX(.37).translate(0,.315,-.285));
    k.add(hood, cyl(.238,.205,.292).translate(0,.587,0));
    k.add(WOOD_DARK, cyl(.243,.25,.089).translate(0,.446,0),
      box(.073,.32,.066).rotateZ(-.66).translate(0,.607,.196));
    k.add(GOLD, box(.109,.078,.036).translate(0,.446,.244));
    for (const side of [-1,1]) {
      k.add(level > 1 ? trim : hood, ball(.138).scale(1,.76,1).translate(side*.222,.699,.015));
      k.add(cloak, ball(.132).scale(.88,.84,1.21).translate(side*.215,.64,.091));
    }
    if (operator) {
      k.add(WOOD, box(.147,.149,.387).rotateY(-.52).translate(-.264,.636,.179));
      k.add(WOOD_DARK, ball(.118).translate(-.369,.634,.358), ball(.118).translate(.214,.61,.23));
    }
    // A peaked hood over a recessed face and scarf.
    k.add(cloak, cyl(.226,.304,.191,8).translate(0,.782,-.036));
    k.add(hood, cyl(.286,.312,.327,8).translate(0,1.01,-.044),
      cyl(.145,.301,.159,8).translate(0,1.238,-.067),
      cone(.167,.32,6).rotateX(-1.27).translate(0,1.249,-.239));
    k.add(0x142434, cyl(.243,.243,.138,8).rotateX(Math.PI/2).translate(0,.987,.179));
    k.add(0xefae79, box(.316,.157,.05).translate(0,.978,.248));
    for (const side of [-1,1]) {
      k.add(0x291e29, box(.047,.079,.024).translate(side*.083,.985,.283));
      k.add(hood, box(.084,.255,.087).rotateZ(side*.14).translate(.207*side,.976,.228));
      k.add(trim, box(.275,.053,.11).rotateZ(-side*.396).translate(.12*side,1.117,.224));
    }
    k.add(cloak, box(.348,.108,.118).translate(0,.873,.233));
    k.add(sky, cyl(.276,.241,.094).translate(0,.797,.023));
    k.add(GOLD, gem(.084).translate(-.128,.782,.265));
    if (level >= 2) {
      k.add(trim, cyl(.295,.304,.051).translate(0,1.149,-.049));
      k.add(level === 3 ? 0xea5832 : ivory,
        gem(.128).scale(.66,1.93,.82).rotateX(-.87).rotateZ(.238).translate(-.163,1.325,-.152));
    }
    if (level === 3) {
      k.add(GOLD, gem(.114).scale(.88,1.26,.76).translate(0,1.192,.244),
        gem(.09).scale(.75,2.13,.77).rotateX(-.49).translate(-.12,1.373,-.072));
      k.glow(inlay, gem(.072).scale(.88,1.36,.8).translate(0,1.192,.293));
    }
    // Fletching peeks over the opposite shoulder from the plume.
    const back = (g: T.BufferGeometry) => g.rotateZ(-.39).translate(.149,.655,-.262);
    k.add(WOOD, back(cyl(.123,.096,.503,6)));
    k.add(trim, back(cyl(.134,.13,.062,6).translate(0,.225,0)));
    for (const side of [-1,0,1]) {
      const x = side*.073, y = side ? .42 : .487;
      k.add(WOOD_LIT, back(box(.036,y,.036).translate(x,.18+y*.32,0)));
      k.add(side ? ivory : 0xe95127, back(box(.064,.156,.082).translate(x,y,.013)));
    }
  });
}

export class WallArcher extends T.Group {
  private stance = new T.Group();
  private string: T.Mesh;
  private arrow: T.Mesh;
  private bow = new T.Group();

  constructor(level: number, inlay: number) {
    super();
    this.add(this.stance);
    this.stance.add(ranger(level,inlay), this.bow);
    this.bow.position.set(-.166,.734,.014);
    const trim = level === 3 ? GOLD : level === 2 ? ivory : WOOD_LIT;
    const stave = shape('archer-stave-' + level, k => {
      k.add(hood, box(.148,.139,.309).translate(-.052,-.046,.205));
      k.add(WOOD, cyl(.068,.068,.342,6).translate(0,0,.537));
      k.add(WOOD_DARK, ball(.114).translate(-.012,0,.505));
      for (const s of [-1,1]) {
        k.add(trim, box(.088,.29,.086).rotateX(-s*.257).translate(0,s*.264,.504),
          box(.068,.262,.071).rotateX(-s*.7).translate(0,s*.479,.389));
        k.add(GOLD, ball(.057).translate(0,s*.552,.313));
      }
    });
    this.string = shape('ranger-string', k => {
      for (const s of [-1,1])
        k.add(ivory, box(.025,.624,.023).rotateX(s*.48).translate(0,s*.276,-.144));
    });
    this.string.position.z = .313;
    this.arrow = shape('ranger-arrow-' + inlay, k => {
      k.add(WOOD_DARK, box(.295,.104,.12).rotateY(-.23).translate(.183,-.021,.015));
      k.add(WOOD, ball(.087).translate(.053,0,.003));
      k.add(ivory, box(.035,.036,.72).translate(.006,.026,.36));
      k.glow(inlay, cone(.083,.209,4).rotateX(Math.PI/2).translate(.006,.026,.789));
    });
    this.string.castShadow = this.arrow.castShadow = false;
    this.bow.add(stave, this.string, this.arrow);
    this.pose(0,0,0,false);
  }

  pose(beat: number, ready: number, release: number, disabled: boolean, pitch = 0) {
    const breath = Math.sin(beat) * .019;
    this.stance.rotation.x = disabled ? .34 : .034 + breath - .113*release - .054*ready;
    this.stance.scale.y = disabled ? .63 : 1 + .044*ready - .051*release;
    this.bow.rotation.x = disabled ? .67 : .219 - (.24 + pitch)*ready - .41*release + breath;
    this.bow.rotation.z = -.39 + .35*ready + .24*release;
    this.bow.position.y = .73 + ready*.061 + release*.096;
    this.string.scale.z = .13 + ready*.73;
    // Retain the hand and forearm when the shaft leaves. Stow the next
    // arrow close to the bow so it never reaches the adjacent archer.
    this.arrow.scale.z = disabled ? .06 : .06 + (.65 + .29*ready)*(1 - T.MathUtils.smoothstep(release,.02,.35));
    this.arrow.position.z = .313 - this.string.scale.z*.288;
  }

  origin(v: T.Vector3) {
    this.bow.localToWorld(v.set(0,.025,.85));
  }
}
