import { Component, OnInit, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { SesionEnCursoService } from '../services/sesion-en-curso.service';
import { BienvenidaService } from '../services/bienvenida.service';
import { PomodoroAlarmaService } from '../services/pomodoro-alarma.service';
import { PerfilService } from '../services/perfil.service';
import { PantallaActivaService } from '../services/pantalla-activa.service';
import { reloj } from '../utils/fechas';

@Component({
  selector: 'app-tabs',
  templateUrl: 'tabs.page.html',
  styleUrls: ['tabs.page.scss'],
  standalone: false,
})
export class TabsPage implements OnInit {
  private router = inject(Router);
  readonly sesion = inject(SesionEnCursoService);
  readonly bienvenida = inject(BienvenidaService);
  private alarma = inject(PomodoroAlarmaService);
  private perfiles = inject(PerfilService);
  /** Se crea acá para que mantenga la pantalla encendida mientras se practica. */
  private pantalla = inject(PantallaActivaService);
  readonly reloj = reloj;

  /** En pantallas anchas la barra de pestañas pasa a ser un menú lateral. */
  private readonly mqEscritorio = window.matchMedia('(min-width: 992px)');
  readonly escritorio = signal(this.mqEscritorio.matches);

  readonly pasos = [
    { icon: 'pulse-outline', titulo: 'Metrónomo y afinador', texto: 'Tempo con acentos, subdivisiones y tap tempo. Afinador por instrumento.' },
    { icon: 'calendar-outline', titulo: 'Práctica', texto: 'Armá rutinas por día, semana o mes y cronometrá tus sesiones con pomodoro.' },
    { icon: 'mic-outline', titulo: 'Estudio', texto: 'Grabá pistas una sobre otra, sumá una batería y descargá la mezcla.' },
    { icon: 'library-outline', titulo: 'Biblioteca', texto: 'Buscá canciones en internet y guardá enlaces y partituras en PDF.' },
    { icon: 'stats-chart-outline', titulo: 'Progreso', texto: 'Tus minutos y tu evolución de tempo, semana a semana.' },
    { icon: 'person-circle-outline', titulo: 'Tu perfil', texto: 'Tocá tu foto arriba a la derecha para cambiar la apariencia, tus datos o cerrar sesión.' },
  ];

  get nombre(): string {
    return this.perfiles.perfil?.nombre ?? '';
  }

  ngOnInit() {
    this.mqEscritorio.addEventListener('change', e => this.escritorio.set(e.matches));
    this.alarma.iniciar();
    setTimeout(() => this.bienvenida.alEntrar(), 600);
  }

  /** La pastilla de "sesión en curso" no se muestra dentro de la propia sesión. */
  readonly enSesion = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(() => this.router.url.startsWith('/tabs/practica/sesion'))
    ),
    { initialValue: this.router.url.startsWith('/tabs/practica/sesion') }
  );
}
