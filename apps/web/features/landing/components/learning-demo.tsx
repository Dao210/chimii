import Image from "next/image";
import { useState } from "react";
import { Blocks, Grid2X2, Lightbulb, RotateCcw } from "lucide-react";
import {
  activities,
  type Activity,
  type InventionCopy,
} from "./invention-copy";
import { BrickCar, ButtonLight } from "./learning-illustrations";
import styles from "./invention-landing.module.css";

export function ActivityIcon({ activity }: { activity: Activity }) {
  const Icon = { hanzi: Grid2X2, bricks: Blocks, circuit: Lightbulb }[activity];
  return <Icon size={28} strokeWidth={1.6} aria-hidden />;
}

type DemoProps = {
  active: Activity;
  select: (key: Activity) => void;
  copy: InventionCopy;
};

export function LearningDemo({ active, select, copy }: DemoProps) {
  const item = copy.activities[active];
  const [round, setRound] = useState(0);

  return (
    <section
      className={styles.demo}
      id="how-it-works"
      aria-label={copy.examples}
    >
      <div className={styles.pitch}>
        <h2>{item.question}</h2>
        <p>{item.prompt}</p>
        <div
          className={styles.switches}
          role="group"
          aria-label={copy.examples}
        >
          {activities.map((key) => (
            <button
              type="button"
              aria-pressed={active === key}
              key={key}
              onClick={() => select(key)}
            >
              <ActivityIcon activity={key} />
              {copy.activities[key].action}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.paper}>
        <div className={styles.paperTop}>
          <strong>{item.panel}</strong>
          <span>{item.subject}</span>
          <button type="button" onClick={() => setRound((n) => n + 1)}>
            <RotateCcw aria-hidden size={15} />
            {copy.reset}
          </button>
        </div>
        <div key={round}>
          {active === "hanzi" && <Puzzle copy={copy.puzzle} />}
          {active === "bricks" && <Car copy={copy.car} />}
          {active === "circuit" && <Circuit copy={copy.lamp} />}
        </div>
      </div>
    </section>
  );
}

// Two outlines from the 奇 entry keep the public sample independent of the full lesson library.
function Puzzle({ copy }: { copy: InventionCopy["puzzle"] }) {
  const [piece, setPiece] = useState("");
  const solved = piece === "大";
  const feedback = solved
    ? copy.done
    : piece === "木"
      ? copy.extra
      : piece === "人"
        ? copy.add
        : copy.missing;
  return (
    <>
      <div className={styles.stage}>
        <div className={styles.grid} aria-hidden>
          {solved ? (
            <Image
              src="/learning/qi-top.svg"
              unoptimized
              width={160}
              height={160}
              alt=""
            />
          ) : (
            <span>?</span>
          )}
          <Image
            src="/learning/qi-bottom.svg"
            unoptimized
            width={160}
            height={160}
            alt=""
          />
        </div>
        <div className={styles.pieces} lang="zh-Hans">
          {["木", "大", "人"].map((c) => (
            <button
              type="button"
              key={c}
              disabled={solved}
              data-picked={piece === c}
              onClick={() => setPiece(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className={styles.feedback} data-success={solved}>
        {feedback}
      </p>
    </>
  );
}

function Car({ copy }: { copy: InventionCopy["car"] }) {
  const [step, setStep] = useState(1);
  const [turned, setTurned] = useState(false);
  return (
    <>
      <div className={styles.build}>
        <BrickCar step={step} turned={turned} />
        <div className={styles.controls}>
          <button
            type="button"
            disabled={step === 1}
            onClick={() => {
              setTurned(false);
              setStep(step - 1);
            }}
          >
            {copy.previous}
          </button>
          <span>{step} / 3</span>
          <button
            type="button"
            onClick={() => (step < 3 ? setStep(step + 1) : setTurned(!turned))}
          >
            {step === 3 ? copy.turn : copy.next}
          </button>
        </div>
      </div>
      <p role="status" className={styles.feedback} data-success={step === 3}>
        {copy.hints[turned ? 3 : step - 1]}
      </p>
    </>
  );
}

function Circuit({ copy }: { copy: InventionCopy["lamp"] }) {
  const [powered, setPowered] = useState(true);
  const [pressed, setPressed] = useState(true);
  const on = powered && pressed;
  return (
    <>
      <div className={styles.build}>
        <ButtonLight powered={powered} pressed={pressed} />
        <div className={styles.controls}>
          <button type="button" onClick={() => setPowered(!powered)}>
            {powered ? copy.switchOff : copy.switchOn}
          </button>
          <button type="button" onClick={() => setPressed(!pressed)}>
            {pressed ? copy.release : copy.press}
          </button>
        </div>
      </div>
      <p role="status" className={styles.feedback} data-success={on}>
        {!powered ? copy.noPower : on ? copy.on : copy.off}
      </p>
    </>
  );
}
