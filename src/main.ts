import * as BABYLON from '@babylonjs/core';
import HavokPhysics from '@babylonjs/havok';
import '@babylonjs/loaders/glTF';

class PhysicsSandbox {
  private canvas: HTMLCanvasElement;
  private engine: BABYLON.Engine;
  private scene: BABYLON.Scene;
  private player: BABYLON.Mesh | null = null;
  private skeleton: BABYLON.Skeleton | null = null;
  private physicsBody: BABYLON.PhysicsBody | null = null;
  private keys: { [key: string]: boolean } = {};
  private speed = 5;
  private walkCycle = 0;
  private isMoving = false;
  private boneMap: { [key: string]: BABYLON.Bone } = {};

  constructor(canvasId: string) {
    this.canvas = document.getElementById(canvasId) as HTMLCanvasElement;
    this.engine = new BABYLON.Engine(this.canvas, true);
    this.scene = new BABYLON.Scene(this.engine);
  }

  async start() {
    const havok = await HavokPhysics({
      locateFile: (file) => `/${file}`,
    });
    const plugin = new BABYLON.HavokPlugin(true, havok);
    this.scene.enablePhysics(new BABYLON.Vector3(0, -9.81, 0), plugin);

    const camera = new BABYLON.UniversalCamera(
      'camera',
      new BABYLON.Vector3(0, 3, -8),
      this.scene,
    );
    camera.setTarget(new BABYLON.Vector3(0, 1, 0));
    camera.attachControl(this.canvas, true);

    const light = new BABYLON.HemisphericLight(
      'light',
      new BABYLON.Vector3(0, 1, 0),
      this.scene,
    );
    light.intensity = 0.7;

    this.createGround();
    await this.createPlayer();
    this.setupControls();

    this.engine.runRenderLoop(() => {
      this.updatePlayer();
      this.scene.render();
    });

    window.addEventListener('resize', () => this.engine.resize());
  }

  private createGround() {
    const ground = BABYLON.MeshBuilder.CreateGround(
      'ground',
      { width: 30, height: 30 },
      this.scene,
    );
    const shape = new BABYLON.PhysicsShapeBox(
      new BABYLON.Vector3(0, -0.5, 0),
      BABYLON.Quaternion.Identity(),
      new BABYLON.Vector3(30, 1, 30),
      this.scene,
    );
    const body = new BABYLON.PhysicsBody(
      ground,
      BABYLON.PhysicsMotionType.STATIC,
      false,
      this.scene,
    );
    body.shape = shape;
  }

  private async createPlayer() {
    const result = await BABYLON.SceneLoader.ImportMeshAsync(
      '',
      '/models/',
      'x_bot.glb',
      this.scene,
    );

    result.meshes.forEach((mesh) => {
      if (mesh.skeleton) {
        console.log(mesh);
        console.log(
          'Bones:',
          mesh.skeleton.bones.map((b) => b.name),
        );
      }
    });

    // this.player = result.meshes[0] as BABYLON.Mesh;
    // this.skeleton = result.skeletons[0] || null;

    // this.player.position.set(0, 2, 0);
    // this.player.rotation.x = -Math.PI / 2;

    // result.meshes.forEach((m) => {
    //   if (m !== this.player) {
    //     m.scaling.setAll(1);
    //   }
    // });

    // const capsule = new BABYLON.PhysicsShapeCapsule(
    //   new BABYLON.Vector3(0, -0.6, 0),
    //   new BABYLON.Vector3(0, 0.6, 0),
    //   0.3,
    //   this.scene,
    // );

    // this.physicsBody = new BABYLON.PhysicsBody(
    //   this.player,
    //   BABYLON.PhysicsMotionType.DYNAMIC,
    //   false,
    //   this.scene,
    // );
    // this.physicsBody.shape = capsule;
    // this.physicsBody.setMassProperties({ mass: 75 });
    // this.physicsBody.setLinearVelocity(BABYLON.Vector3.Zero());
    // this.physicsBody.setAngularVelocity(BABYLON.Vector3.Zero());
  }

  private getBone(name: string): BABYLON.Bone | null {
    return this.boneMap[name] || null;
  }

  private setBoneRotation(
    bone: BABYLON.Bone | null,
    x: number,
    y: number,
    z: number,
  ) {
    if (!bone) return;

    bone.rotation = new BABYLON.Vector3(x, y, z);
  }

  private updatePlayer() {
    if (!this.physicsBody || !this.player) return;

    let dx = 0;
    let dz = 0;
    if (this.keys['w']) dz = 1;
    if (this.keys['s']) dz = -1;
    if (this.keys['a']) dx = -1;
    if (this.keys['d']) dx = 1;

    this.isMoving = dx !== 0 || dz !== 0;

    if (this.isMoving) {
      const len = Math.sqrt(dx * dx + dz * dz);
      dx /= len;
      dz /= len;

      const targetVel = new BABYLON.Vector3(
        dx * this.speed,
        0,
        dz * this.speed,
      );
      const currentVel = new BABYLON.Vector3();
      this.physicsBody.getLinearVelocityToRef(currentVel);

      const error = new BABYLON.Vector3(
        targetVel.x - currentVel.x,
        0,
        targetVel.z - currentVel.z,
      );

      const force = error.scale(15 * 75);
      this.physicsBody.applyImpulse(
        force.scale(this.engine.getDeltaTime() / 1000),
        this.player.getAbsolutePosition(),
      );

      this.walkCycle += (this.engine.getDeltaTime() / 1000) * 8;
    } else {
      const vel = new BABYLON.Vector3();
      this.physicsBody.getLinearVelocityToRef(vel);
      vel.x *= 0.9;
      vel.z *= 0.9;
      this.physicsBody.setLinearVelocity(vel);
    }

    this.animateSkeleton();
  }

  private animateSkeleton() {
    if (!this.skeleton || !this.player) return;

    const time = this.walkCycle;
    const isMoving = this.isMoving;

    // Get bones
    const leftUpperLeg = this.getBone('leftUpperLeg');
    const rightUpperLeg = this.getBone('rightUpperLeg');
    const leftLowerLeg = this.getBone('leftLowerLeg');
    const rightLowerLeg = this.getBone('rightLowerLeg');
    const leftUpperArm = this.getBone('leftUpperArm');
    const rightUpperArm = this.getBone('rightUpperArm');
    const leftLowerArm = this.getBone('leftLowerArm');
    const rightLowerArm = this.getBone('rightLowerArm');
    const spine = this.getBone('spine');
    const head = this.getBone('head');

    if (isMoving) {
      // Walking animation
      const legSwing = Math.sin(time) * 0.4;
      const armSwing = Math.sin(time + Math.PI) * 0.3;
      const bodyBob = Math.abs(Math.sin(time)) * 0.03;

      // Legs - walk cycle
      this.setBoneRotation(leftUpperLeg, legSwing, 0, 0);
      this.setBoneRotation(rightUpperLeg, -legSwing, 0, 0);

      // Knees
      this.setBoneRotation(leftLowerLeg, Math.abs(Math.sin(time)) * 0.2, 0, 0);
      this.setBoneRotation(
        rightLowerLeg,
        Math.abs(Math.sin(time + Math.PI)) * 0.2,
        0,
        0,
      );

      // Arms - swing opposite to legs
      this.setBoneRotation(leftUpperArm, armSwing, 0, 0);
      this.setBoneRotation(rightUpperArm, -armSwing, 0, 0);

      // Elbows - slight bend
      this.setBoneRotation(leftLowerArm, 0.1, 0, 0);
      this.setBoneRotation(rightLowerArm, 0.1, 0, 0);

      // Spine and head - slight bob
      this.setBoneRotation(spine, bodyBob, 0, 0);
      this.setBoneRotation(head, -bodyBob * 0.5, 0, 0);
    } else {
      // Idle pose - slight breathing
      const breathe = Math.sin(Date.now() / 2000) * 0.01;

      // Reset legs to neutral
      this.setBoneRotation(leftUpperLeg, 0, 0, 0);
      this.setBoneRotation(rightUpperLeg, 0, 0, 0);
      this.setBoneRotation(leftLowerLeg, 0, 0, 0);
      this.setBoneRotation(rightLowerLeg, 0, 0, 0);

      // Arms slightly relaxed
      this.setBoneRotation(leftUpperArm, 0.1, 0, 0);
      this.setBoneRotation(rightUpperArm, 0.1, 0, 0);
      this.setBoneRotation(leftLowerArm, 0, 0, 0);
      this.setBoneRotation(rightLowerArm, 0, 0, 0);

      // Spine and head - subtle breathing
      this.setBoneRotation(spine, breathe, 0, 0);
      this.setBoneRotation(head, -breathe * 0.5, 0, 0);
    }

    // Force skeleton to recompute all transform matrices
    this.skeleton.getTransformMatrices(this.player);
  }

  private setupControls() {
    this.scene.actionManager = new BABYLON.ActionManager(this.scene);

    this.scene.actionManager.registerAction(
      new BABYLON.ExecuteCodeAction(
        BABYLON.ActionManager.OnKeyDownTrigger,
        (evt) => {
          this.keys[evt.sourceEvent.key.toLowerCase()] = true;
        },
      ),
    );

    this.scene.actionManager.registerAction(
      new BABYLON.ExecuteCodeAction(
        BABYLON.ActionManager.OnKeyUpTrigger,
        (evt) => {
          this.keys[evt.sourceEvent.key.toLowerCase()] = false;
        },
      ),
    );
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new PhysicsSandbox('renderCanvas').start().catch(console.error);
});
