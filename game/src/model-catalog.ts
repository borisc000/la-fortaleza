import { createModelAnimation } from './model-animation.ts';
import type { ClassDefinition } from './content/class-definition.ts';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createWarriorAsset } from './rendering/warrior-asset.ts';
import { createMageAsset } from './rendering/mage-asset.ts';
import { createArcher } from './rendering/archer.ts';
import { loadWarriorAsset } from './rendering/warrior-asset.ts';
import { createWarrior as organicWarrior } from './rendering/organic-warrior.ts';
import { loadArcherAsset } from './rendering/archer.ts';
import { createArcher as previousArcher } from './rendering/previous-archer.ts';
import { loadMageAsset } from './rendering/mage-asset.ts';
import { createMage as previousMage } from './rendering/previous-mage.ts';
import { createWarrior as previousWarrior } from './rendering/previous-warrior.ts';
import { createWarrior as beforeWarrior } from './rendering/approved-warrior.ts';
import { createMage as beforeMage } from './rendering/approved-mage.ts';
import { createArcher as beforeArcher } from './rendering/approved-archer.ts';
import * as THREE from 'three';
import { createHeroView } from './rendering/hero.ts';
import { classDefinition } from './content/classes.ts';
import { ENEMIES } from './content/enemies.ts';
import { createEnemyModelPreview } from './rendering/combat.ts';
import { createHordeView } from './rendering/horde.ts';
import { createExplorationView } from './rendering/exploration.ts';
import { loadAssets } from './rendering/assets.ts';
import { createWorld } from './rendering/world.ts';
import { disposeSceneMeshes } from './rendering/scene-meshes.ts';
import { createTorchFitting, flameGeometry } from './rendering/torch-flame.ts';
import {
  buildArrow,
  buildBarrel,
  buildCampfire,
  buildCurtainWall,
  buildGate,
  buildLadder,
  buildRam,
  buildShield,
  buildStake,
  createPieceIron,
  createPieceMaterials,
  EAST_CURTAIN_BAY,
  type Kit,
  type PieceMaterials,
  pieceGroup,
} from './rendering/exterior-pieces.ts';
export type ModelView = {
  root: THREE.Object3D;
  character?: ReturnType<typeof createHeroView>;
  framing?: { box: THREE.Box3; radius: number };
  dispose(): void;
  animation?: ReturnType<typeof createModelAnimation>;
};
export type CatalogItem = {
  id: string;
  name: string;
  category: string;
  source: string;
  note: string;
  create(): ModelView | Promise<ModelView>;
};
function characterPreview(view: ReturnType<typeof createHeroView>, definition: ClassDefinition): ModelView {
  return {
    root: view.root,
    character: view,
    animation: createModelAnimation(view, definition),
    dispose() {
      const geometries = new Set<THREE.BufferGeometry>(),
        materials = new Set<THREE.Material>();
      view.root.traverse(node => {
        if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
        if (node instanceof THREE.Mesh) {
          geometries.add(node.geometry);
          (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => materials.add(m));
        }
      });
      geometries.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
    },
  };
}

const enemyArt = {
  thrall: ['horde.ts', 'Silueta encorvada, sudario rasgado y una hoja rescatada del asedio.'],
  soldier: ['enemy-infantry.ts', 'Sombrero de hierro, rodela de madera y espada corta de guarnición.'],
  archer: ['enemy-infantry.ts', 'Capucha azul ceniza, virotes al hombro y ballesta de madera con verga de metal.'],
  charger: ['enemy-charger.ts', 'Cuernos curvados, bandas de asedio y mazo pesado de dos caras.'],
  protector: ['enemy-support.ts', 'Pavés rectangular con marca de hueso, hombros anchos y casco de hierro.'],
  caster: ['enemy-support.ts', 'Capucha alta, hábito de ceniza y báculo con un incensario enjaulado.'],
  elite: ['enemy-lords.ts', 'Armadura asimétrica, manto ocre y núcleo ámbar engastado en el peto.'],
  boss: ['enemy-lords.ts', 'Corona hendida, manto púrpura, núcleo violeta y mandoble.'],
} as const;

export const catalog: CatalogItem[] = [
  ...(['warrior', 'mage', 'archer'] as const).flatMap((id, i) =>
    [false, true].map(before => ({
      id: before ? `${id}-before` : id,
      name: ['Guerrero', 'Mago', 'Arquero'][i] + (before ? ' · Base histórica' : ' · Actual pulido'),
      category: 'Personajes',
      source: id === 'archer' && !before ? 'art/archer-ranger.blend' : `rendering/${before ? 'approved-' : ''}${id}.ts`,
      note: before
        ? 'Revisar silueta, proporciones y equipo.'
        : id === 'warrior'
          ? 'Veterano con cuero, cota de malla, placas curvas y espada articulada. Revisar reposo, movimiento y habilidad.'
          : id === 'archer'
            ? 'Explorador con jubón de cuero y capa corta. En Habilidad puedes revisar el agarre del arco y el anclaje de la cuerda en la mejilla.'
            : 'Malla independiente con esqueleto, creada en Blender. Figura delgada, capucha abierta y túnica continua.',
      create: async () => {
        if (!before && id === 'warrior') await loadWarriorAsset();
        if (!before && id === 'mage') await loadMageAsset();
        if (!before && id === 'archer') await loadArcherAsset();
        return characterPreview(
          before ? [beforeWarrior, beforeMage, beforeArcher][i]() : createHeroView(classDefinition(id)),
          classDefinition(id),
        );
      },
    })),
  ),
  {
    id: 'priest',
    name: 'Sacerdote',
    category: 'Personajes',
    source: 'rendering/mage.ts',
    note: 'Túnica votiva y báculo. Prueba la Liturgia de Agua o Tierra en Habilidades completas.',
    create: async () => {
      await loadMageAsset();
      const definition = classDefinition('priest');
      return characterPreview(createHeroView(definition), definition);
    },
  },
  ...(['warrior', 'mage', 'archer'] as const).map((id, index) => ({
    id: id + '-approved',
    name: ['Guerrero', 'Mago', 'Arquero'][index] + ' · Aprobado 07 nov',
    category: 'Personajes',
    source: 'assets/models/approved-2026-11-07/' + id + '.glb',
    note: 'Malla aprobada el 7 de noviembre, conservada antes de esta pasada de pulido.',
    create: async () => {
      const { scene } = await new GLTFLoader().loadAsync(
        `${import.meta.env.BASE_URL}assets/models/approved-2026-11-07/${id}.glb`,
      );
      const view =
        id === 'warrior'
          ? createWarriorAsset(classDefinition(id).basic, scene)!
          : id === 'mage'
            ? createMageAsset(scene)!
            : createArcher(scene);
      // Factories own copies. Release the temporary loaded template.
      scene.traverse(node => {
        if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          (Array.isArray(node.material) ? node.material : [node.material]).forEach(m => m.dispose());
        }
      });
      return characterPreview(view, classDefinition(id));
    },
  })),
  {
    id: 'warrior-organic',
    name: 'Guerrero · Formas orgánicas anteriores',
    category: 'Personajes',
    source: 'rendering/organic-warrior.ts',
    note: 'Versión inmediatamente anterior preservada.',
    create: () => characterPreview(organicWarrior(), classDefinition('warrior')),
  },
  {
    id: 'archer-previous',
    name: 'Arquero · Pulido anterior',
    category: 'Personajes',
    source: 'rendering/previous-archer.ts',
    note: 'Versión inmediatamente anterior, con hombros equilibrados y paños reflejados.',
    create: () => characterPreview(previousArcher(), classDefinition('archer')),
  },
  {
    id: 'warrior-previous',
    name: 'Guerrero · Pulido anterior',
    category: 'Personajes',
    source: 'rendering/previous-warrior.ts',
    note: 'Versión anterior preservada para comparar la rigidez de torso, hombreras y faldones.',
    create: () => {
      return characterPreview(previousWarrior(), classDefinition('warrior'));
    },
  },
  {
    id: 'mage-previous',
    name: 'Mago · Pulido anterior',
    category: 'Personajes',
    source: 'rendering/previous-mage.ts',
    note: 'Versión anterior conservada para comparación.',
    create: () => characterPreview(previousMage(), classDefinition('mage')),
  },
  ...(['thrall', 'soldier', 'archer', 'charger', 'protector', 'caster', 'elite', 'boss'] as const).map(kind => ({
    id: `enemy-${kind}`,
    name: ENEMIES[kind].name,
    category: 'Enemigos',
    source: `rendering/${enemyArt[kind][0]}`,
    note: enemyArt[kind][1],
    create: () => {
      if (kind !== 'thrall') return createEnemyModelPreview(kind);
      const root = new THREE.Group(),
        view = createHordeView(root);
      const body = root.children[0] as THREE.InstancedMesh;
      body.count = 1;
      body.setMatrixAt(0, new THREE.Matrix4());
      body.instanceMatrix.needsUpdate = true;
      return { root, dispose: () => view.dispose() };
    },
  })),
  ...(['chest', 'fountain', 'coins', 'supply', 'shop', 'capture', 'capture-watch', 'altar'] as const).map((id, i) => ({
    id,
    name: [
      'Cofre',
      'Fuente',
      'Monedas',
      'Suministro',
      'Puesto del mercader',
      'Estandarte de captura',
      'Estandarte de la atalaya',
      'Altar de los Sellos',
    ][i],
    category: 'Objetos',
    source: 'rendering/exploration.ts',
    note: 'Objeto real del escenario, en estado disponible. Revisar lectura a distancia, materiales y detalle.',
    create: () => {
      const root = new THREE.Scene(),
        view = createExplorationView(root);
      const watch = id === 'capture-watch';
      view.update(
        [
          {
            id: 1,
            x: 0,
            z: 0,
            kind: watch ? 'capture' : id,
            captureVariant: watch ? 'watch' : undefined,
            status: 'available',
            discovered: true,
            amount: 1,
            uses: 1,
            region: 'Laboratorio',
          },
        ],
        undefined,
        0,
      );
      root.traverse(o => {
        if (o instanceof THREE.Mesh && o.geometry instanceof THREE.RingGeometry) o.visible = false;
      });
      return { root, dispose: () => view.dispose() };
    },
  })),
  ...(
    [
      {
        id: 'gate',
        name: 'Puerta y torres',
        note: 'Pieza de referencia E2: torres redondas adelantadas, cuerpo de guardia, rastrillo bajado, cadalso de madera y daños de asedio, con el desgaste de E2.2. Sin muralla ni antorchas, que se animan en el juego.',
        build: (kit: Kit, m: PieceMaterials) => buildGate(kit, m),
      },
      {
        id: 'curtain-wall-besieged',
        name: 'Lienzo oriental · Asediado',
        note: 'Tramo de la muralla oriental en Los dominios exteriores, con las almenas astilladas y restos de madera tras el asedio.',
        build: (kit: Kit, m: PieceMaterials) => buildCurtainWall(kit, m, EAST_CURTAIN_BAY),
      },
      {
        id: 'curtain-wall-repaired',
        name: 'Lienzo oriental · Reparado',
        note: 'El mismo tramo con albardillas repuestas, defensa de madera y una bandera entera. Variante preparada para La primera bandera.',
        build: (kit: Kit, m: PieceMaterials) => buildCurtainWall(kit, m, { ...EAST_CURTAIN_BAY, state: 'repaired' }),
      },
      {
        id: 'siege-remains',
        name: 'Restos del asedio',
        note: 'Piezas de la explanada de E2.3: ariete quemado, barril, escala, escudos, flechas, hoguera apagada y estacas. En el juego solo colisionan el ariete, el barril y el pie de la escala.',
        build: (kit: Kit, m: PieceMaterials) => {
          let seed = 7;
          const random = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
          };
          buildRam(kit, m, 0, 0, 0);
          buildBarrel(kit, m, 4.2, -1.6);
          buildLadder(kit, m, new THREE.Vector3(-2.6, 0.06, 3.2), new THREE.Vector3(2.6, 0.06, 3.8), 4);
          buildShield(kit, m, 4.4, 1.3, 0.08, 0.4);
          buildShield(kit, m, 5.7, 0.1, 0.3, 2.2);
          buildCampfire(kit, m, 7.6, -1.6, random);
          for (let i = 0; i < 6; i++) {
            const lean = 0.3 + random() * 0.35,
              turn = Math.PI + (random() - 0.5) * 0.8;
            buildArrow(
              kit,
              m,
              new THREE.Vector3(6 + (i % 3) * 0.7, -0.05, 2.4 + Math.floor(i / 3) * 0.8),
              new THREE.Vector3(Math.sin(turn) * Math.sin(lean), Math.cos(lean), Math.cos(turn) * Math.sin(lean)),
            );
          }
          buildStake(kit, m, new THREE.Vector3(-4.5, 0.07, -1.5), new THREE.Vector3(-2.3, 0.07, -2.4));
          buildStake(kit, m, new THREE.Vector3(-4.8, -0.1, 0.4), new THREE.Vector3(-4.1, 1.8, 0.1));
        },
      },
    ] as const
  ).map(piece => ({
    id: piece.id,
    name: piece.name,
    category: 'Escenario',
    source: 'rendering/exterior-pieces.ts',
    note: piece.note,
    create: async (): Promise<ModelView> => {
      const assets = await loadAssets(4, () => {}),
        materials = createPieceMaterials(assets, [new THREE.Vector4(), new THREE.Vector4()]),
        root = pieceGroup(kit => piece.build(kit, materials), materials.stone);
      // Pieces face +Z in the world; the lab's «Frente» looks along −Z like the characters.
      root.rotation.y = Math.PI;
      return {
        root,
        dispose() {
          root.traverse(o => {
            if (o instanceof THREE.Mesh) o.geometry.dispose();
          });
          Object.values(materials).forEach(m => m.dispose());
          assets.dispose();
        },
      };
    },
  })),
  {
    id: 'torch-wall',
    name: 'Antorcha de la fortaleza',
    category: 'Escenario',
    source: 'rendering/torch-flame.ts',
    note: 'Soporte de hierro de la puerta y llama de tres lenguas compartida con los fuegos de El corazón de piedra.',
    create: () => {
      const { root } = createTorchFitting(
        new THREE.Vector3(),
        new THREE.Vector3(0, 0.35, 0.55),
        createPieceIron([new THREE.Vector4(), new THREE.Vector4()]),
        flameGeometry(),
      );
      return { root, dispose: () => disposeSceneMeshes(root) };
    },
  },
  {
    id: 'world',
    name: 'Los dominios exteriores',
    category: 'Escenario',
    source: 'rendering/world.ts',
    note: 'Conjunto completo del mapa, incluido terreno lejano. La arquitectura está agrupada por material: el lienzo oriental y la puerta se pueden inspeccionar por separado.',
    create: async () => {
      const assets = await loadAssets(4, () => {}),
        world = createWorld(assets);
      world.scene.remove(world.hero.root);
      const lights: THREE.Object3D[] = [];
      world.scene.traverse(o => {
        if (o instanceof THREE.Light) lights.push(o);
      });
      lights.forEach(o => o.removeFromParent());
      return {
        root: world.scene,
        dispose() {
          world.scene.add(world.hero.root);
          world.dispose();
          assets.dispose();
        },
      };
    },
  },
];
