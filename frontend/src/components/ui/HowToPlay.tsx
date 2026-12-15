import { useEffect, useRef, useState } from 'react';
import { SCORE } from '../../core/classes';
import { tr } from '../../core/i18n';
import { GUIDE_SLIDES, closeGuide, stepGuide, useGuide, type GuideSlide } from '../../store/guide';
import { useLang } from './useLang';

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

function slideText(id: GuideSlide['id']): { title: string; body: string } {
  switch (id) {
    case 'turn':
      return {
        title: tr('Tu turno', 'Your turn'),
        body: tr(
          'Cada turno tienes 2 acciones: moverte, atacar, abrir un cofre o usar tu habilidad (Q). Toca una casilla celeste para caminar y un monstruo para golpearlo. E pasa el turno.',
          'Each turn you get 2 actions: move, attack, open a chest or use your ability (Q). Click a cyan tile to walk and a monster to strike it. E ends your turn.',
        ),
      };
    case 'monsters':
      return {
        title: tr('Los monstruos', 'The monsters'),
        body: tr(
          `Cuando todos jugaron, los monstruos se mueven y atacan. Pulsa D para ver en rojo dónde pueden golpearte. Si caes, pierdes ${-SCORE.death} puntos y vuelves a la entrada con media vida.`,
          `Once everyone has played, the monsters move and strike. Press D to see in red where they can hit you. If you fall, you lose ${-SCORE.death} points and come back at the entrance with half your health.`,
        ),
      };
    case 'stairs':
      return {
        title: tr('Más abajo, más puntos', 'Deeper means more points'),
        body: tr(
          'Cada piso tiene un guardián. Al vencerlo aparece una escalera con un haz de luz: písala y todo el grupo baja al piso siguiente, más peligroso y con mejores premios.',
          'Every floor has a guardian. Beat it and stairs with a beam of light appear: step on them and the whole party goes down to the next floor, deadlier and richer.',
        ),
      };
    case 'lich':
      return {
        title: tr('El Rey Liche', 'The Lich King'),
        body: tr(
          `Espera en el último piso. El golpe final da +${SCORE.boss} puntos (más en incursiones largas) y termina la partida; si nadie lo mata, termina al acabarse las rondas. Gana quien sumó más puntos.`,
          `He waits on the last floor. The final blow is worth +${SCORE.boss} points (more in longer raids) and ends the match; if nobody kills him, it ends when the rounds run out. The top scorer wins.`,
        ),
      };
    case 'pot':
      return {
        title: tr('El pozo, en Stellar', 'The pot, on Stellar'),
        body: tr(
          'Cada jugador pone la misma apuesta (1, 5 o 10 USDC o USDT0) con una sola firma. Un contrato de Stellar guarda el pozo y, al terminar, le paga todo al ganador automáticamente. Cualquiera puede verificar la partida con su replay.',
          'Every player stakes the same amount (1, 5 or 10 USDC or USDT0) with a single signature. A Stellar contract holds the pot and pays all of it to the winner automatically. Anyone can verify the match with its replay.',
        ),
      };
  }
}

/** A gameplay clip that loops like a GIF, with a pause button (it moves on its own). */
function Clip({ name, label }: { name: string; label: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => setPlaying(false));
    else v.pause();
  };
  return (
    <>
      <video
        ref={video}
        src={`/guide/${name}.webm`}
        poster={`/guide/${name}.jpg`}
        aria-label={label}
        autoPlay
        muted
        loop
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="h-full w-full object-cover"
      />
      <button
        onClick={toggle}
        aria-label={playing ? tr('Pausar el clip', 'Pause the clip') : tr('Reproducir el clip', 'Play the clip')}
        title={playing ? tr('Pausar', 'Pause') : tr('Reproducir', 'Play')}
        className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full border border-gold-700/50 bg-obsidian-900/80 text-xs text-gold-100 transition hover:border-gold-300"
      >
        {playing ? '❚❚' : '▶'}
      </button>
    </>
  );
}

/** Three equal stakes go into the contract, the whole pot goes to the winner. */
function PotPicture() {
  const seats = [tr('Jugador 1', 'Player 1'), tr('Jugador 2', 'Player 2'), tr('Jugador 3', 'Player 3')];
  return (
    <div className="grid h-full place-items-center bg-[radial-gradient(ellipse_at_center,rgba(120,90,30,0.22),transparent_70%)] px-3">
      <div className="flex items-center gap-3 sm:gap-7">
        <ul className="space-y-2.5">
          {seats.map((s) => (
            <li key={s} className="flex items-center gap-2 rounded-full border border-slate-600/60 bg-obsidian-900/80 py-1.5 pl-2 pr-3.5 text-[13px] text-slate-200">
              <span aria-hidden className="h-4 w-4 rounded-full border border-gold-200/80 bg-gradient-to-br from-gold-200 to-gold-600 shadow-[0_0_8px_rgba(251,191,36,0.5)]" />
              {s} <b className="text-gold-200">1 USDC</b>
            </li>
          ))}
        </ul>
        <span aria-hidden className="guide-flow text-3xl text-gold-300">➜</span>
        <div className="rounded-xl border border-gold-500/50 bg-gold-500/10 px-5 py-4 text-center">
          <div aria-hidden className="text-4xl">🔒</div>
          <div className="mt-1.5 font-display text-[12px] font-bold tracking-widest text-gold-200 uppercase">{tr('Contrato', 'Contract')}</div>
          <div className="text-[13px] text-slate-300">{tr('pozo', 'pot')} 3 USDC</div>
        </div>
        <span aria-hidden className="guide-flow text-3xl text-gold-300">➜</span>
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-400/10 px-5 py-4 text-center">
          <div aria-hidden className="text-4xl">👑</div>
          <div className="mt-1.5 font-display text-[12px] font-bold tracking-widest text-emerald-200 uppercase">{tr('Ganador', 'Winner')}</div>
          <div className="text-[13px] font-bold text-emerald-100">+3 USDC</div>
        </div>
      </div>
    </div>
  );
}

function Modes() {
  const modes = [
    { icon: '🎯', name: tr('Práctica', 'Practice'), text: tr('sin dinero ni wallet, para aprender', 'no money or wallet, just to learn') },
    { icon: '🤖', name: tr('vs IA', 'vs AI'), text: tr('contra bots, con fichas de prueba de Testnet', 'against bots, with Testnet test tokens') },
    { icon: '⚔', name: tr('Multijugador', 'Multiplayer'), text: tr('de 2 a 4 personas', '2 to 4 people') },
  ];
  return (
    <ul className="mt-3 grid gap-2 sm:grid-cols-3">
      {modes.map((m) => (
        <li key={m.name} className="rounded-lg border border-gold-700/30 bg-obsidian-900/60 px-3 py-2 text-[12px] leading-snug text-slate-300">
          <span aria-hidden>{m.icon}</span> <b className="text-gold-100">{m.name}</b>: {m.text}
        </li>
      ))}
    </ul>
  );
}

/** "How to play": a few slides with clips of the real game. Skippable, ES/EN. */
export function HowToPlay() {
  useLang();
  const { open, slide } = useGuide();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if (e.key === 'Escape') closeGuide();
      else if (e.key === 'ArrowRight') stepGuide(1);
      else if (e.key === 'ArrowLeft') stepGuide(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  const current = GUIDE_SLIDES[slide];
  const text = slideText(current.id);
  const last = slide === GUIDE_SLIDES.length - 1;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      {/* As wide as the clip can be while the whole card still fits the window's height */}
      <div className="panel panel-ornate pop-in w-full p-4 sm:p-5" style={{ maxWidth: 'min(48rem, calc((100vh - 21rem) * 16 / 9 + 2.5rem))' }}>
        <header className="flex items-center justify-between gap-3">
          <span className="font-display text-[11px] font-bold tracking-[0.3em] text-gold-300 uppercase">
            {tr('Cómo se juega', 'How to play')} · {slide + 1}/{GUIDE_SLIDES.length}
          </span>
          <button className="text-[12px] text-slate-400 underline-offset-2 hover:text-gold-200 hover:underline" onClick={closeGuide}>
            {tr('Saltar guía', 'Skip guide')}
          </button>
        </header>

        <figure className="relative mt-3 aspect-video overflow-hidden rounded-lg border border-gold-700/30 bg-black">
          {current.clip ? <Clip key={current.clip} name={current.clip} label={text.title} /> : <PotPicture />}
        </figure>

        <h2 id="guide-title" className="mt-4 font-display text-xl font-bold text-gold-100">
          {text.title}
        </h2>
        <p className="mt-1.5 text-[14px] leading-relaxed text-slate-300">{text.body}</p>
        {current.id === 'pot' && <Modes />}

        <footer className="mt-4 flex items-center justify-between gap-3">
          <button className="btn-ghost !px-4 !py-2 text-sm disabled:opacity-30" onClick={() => stepGuide(-1)} disabled={slide === 0}>
            ← {tr('Anterior', 'Back')}
          </button>
          <div className="flex gap-1.5">
            {GUIDE_SLIDES.map((s, k) => (
              <button
                key={s.id}
                onClick={() => stepGuide(k - slide)}
                aria-label={`${tr('Ir a', 'Go to')} ${k + 1}`}
                aria-current={k === slide}
                className={`h-2 rounded-full transition-all ${k === slide ? 'w-6 bg-gold-300' : 'w-2 bg-slate-600 hover:bg-slate-400'}`}
              />
            ))}
          </div>
          {last ? (
            <button className="btn-primary !px-5 !py-2 text-sm" onClick={closeGuide} autoFocus>
              {tr('¡A jugar!', 'Let’s play!')}
            </button>
          ) : (
            <button className="btn-primary !px-5 !py-2 text-sm" onClick={() => stepGuide(1)} autoFocus>
              {tr('Siguiente', 'Next')} →
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
