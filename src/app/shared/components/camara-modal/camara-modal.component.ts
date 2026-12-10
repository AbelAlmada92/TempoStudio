import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { ModalController } from '@ionic/angular';

/** Cámara del navegador para sacar la foto de perfil (en Android/iOS se usa la cámara nativa). */
@Component({
  selector: 'app-camara-modal',
  standalone: false,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button (click)="cerrar()">{{ 'Cancelar' | t }}</ion-button>
        </ion-buttons>
        <ion-title>{{ 'Sacar foto' | t }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <div class="viewer" [class.is-mirror]="frontal()">
        @if (foto()) {
          <img [src]="foto()" [alt]="'Vista previa de la foto' | t" />
        }
        <video #video [hidden]="!!foto()" autoplay playsinline muted></video>
        <div class="viewer__mask" aria-hidden="true"></div>
        @if (error()) {
          <div class="viewer__error">
            <ion-icon name="videocam-off-outline" aria-hidden="true"></ion-icon>
            <p>{{ error() }}</p>
            <ion-button size="small" fill="outline" (click)="usarArchivo()">{{ 'Elegir una imagen' | t }}</ion-button>
          </div>
        }
      </div>

      @if (!foto()) {
        <div class="bar">
          <span class="bar__side"></span>
          <button type="button" class="shutter" [disabled]="!listo()" (click)="capturar()" [attr.aria-label]="'Sacar foto' | t"
            [appTip]="'Sacar foto' | t"></button>
          @if (variasCamaras()) {
            <ion-button class="bar__side" fill="clear" (click)="girar()" [appAria]="'Cambiar de cámara' | t" [appTip]="'Cambiar de cámara' | t">
              <ion-icon slot="icon-only" name="camera-reverse-outline"></ion-icon>
            </ion-button>
          } @else {
            <span class="bar__side"></span>
          }
        </div>
      } @else {
        <div class="actions">
          <ion-button fill="outline" (click)="repetir()">
            <ion-icon slot="start" name="refresh" aria-hidden="true"></ion-icon>{{ 'Repetir' | t }}
          </ion-button>
          <ion-button class="btn-primary" (click)="usar()">
            <ion-icon slot="start" name="checkmark" aria-hidden="true"></ion-icon>{{ 'Usar foto' | t }}
          </ion-button>
        </div>
      }
    </ion-content>
  `,
  styles: `
    .viewer {
      position: relative;
      width: min(100%, 420px);
      aspect-ratio: 1;
      margin: 8px auto 20px;
      border-radius: 24px;
      overflow: hidden;
      background: #000;
    }
    .viewer video,
    .viewer img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .viewer.is-mirror video {
      transform: scaleX(-1);
    }
    .viewer__mask {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      box-shadow: 0 0 0 999px rgba(0, 0, 0, 0.45);
      pointer-events: none;
    }
    .viewer__error {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 24px;
      text-align: center;
      color: #fff;
      z-index: 1;
    }
    .viewer__error ion-icon {
      font-size: 40px;
    }
    .bar {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      max-width: 420px;
      margin: 0 auto;
    }
    .bar__side {
      justify-self: center;
    }
    .shutter {
      width: 74px;
      height: 74px;
      border-radius: 50%;
      border: 5px solid var(--ion-color-primary);
      background: var(--ion-text-color);
      box-shadow: inset 0 0 0 4px var(--ion-background-color);
      cursor: pointer;
    }
    .shutter:disabled {
      opacity: 0.4;
    }
    .actions {
      display: flex;
      justify-content: center;
      gap: 10px;
    }
  `,
})
export class CamaraModalComponent implements AfterViewInit, OnDestroy {
  @ViewChild('video') video!: ElementRef<HTMLVideoElement>;
  private modalCtrl = inject(ModalController);
  private stream?: MediaStream;

  readonly foto = signal<string | null>(null);
  readonly listo = signal(false);
  readonly error = signal<string | null>(null);
  readonly frontal = signal(true);
  readonly variasCamaras = signal(false);

  ngAfterViewInit() {
    this.abrir();
  }

  ngOnDestroy() {
    this.detener();
  }

  private async abrir() {
    this.detener();
    this.listo.set(false);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: this.frontal() ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      });
      const v = this.video.nativeElement;
      v.srcObject = this.stream;
      await v.play();
      this.listo.set(true);
      this.error.set(null);
      const dispositivos = await navigator.mediaDevices.enumerateDevices();
      this.variasCamaras.set(dispositivos.filter(d => d.kind === 'videoinput').length > 1);
    } catch (e) {
      const nombre = (e as DOMException)?.name;
      this.error.set(
        nombre === 'NotAllowedError'
          ? 'No diste permiso para usar la cámara. Podés habilitarlo en el navegador o elegir una imagen.'
          : 'No encontramos una cámara disponible.'
      );
    }
  }

  capturar() {
    const v = this.video.nativeElement;
    const lado = Math.min(v.videoWidth, v.videoHeight);
    if (!lado) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = lado;
    const ctx = canvas.getContext('2d')!;
    if (this.frontal()) {
      // Guardamos la foto tal como se ve en el "espejo".
      ctx.translate(lado, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, (v.videoWidth - lado) / 2, (v.videoHeight - lado) / 2, lado, lado, 0, 0, lado, lado);
    this.foto.set(canvas.toDataURL('image/jpeg', 0.9));
    this.detener();
  }

  repetir() {
    this.foto.set(null);
    this.abrir();
  }

  girar() {
    this.frontal.update(f => !f);
    this.abrir();
  }

  usar() {
    this.modalCtrl.dismiss(this.foto());
  }

  usarArchivo() {
    this.modalCtrl.dismiss('archivo');
  }

  cerrar() {
    this.modalCtrl.dismiss(null);
  }

  private detener() {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = undefined;
  }
}
