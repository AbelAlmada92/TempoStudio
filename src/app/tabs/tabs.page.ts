import { Component, OnInit, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { SesionEnCursoService } from '../services/sesion-en-curso.service';
import { BienvenidaService } from '../services/bienvenida.service';
import { PomodoroAlarmaService } from '../services/pomodoro-alarma.service';
import { PerfilService } from '../services/perfil.service';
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
  readonly reloj = reloj;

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
