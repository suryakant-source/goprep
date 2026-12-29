"use client";

import Link from "next/link";
import { useState } from "react";
import type { Scene, TutorStyle } from "@/shared/types";

interface SceneCardProps {
  scene: Scene;
  defaultStyle: TutorStyle;
}

export function SceneCard({ scene, defaultStyle }: SceneCardProps) {
  const [style, setStyle] = useState<TutorStyle>(defaultStyle);

  return (
    <article className="flex h-full flex-col rounded-xl border border-neutral-200 p-4">
      <h3 className="text-base font-semibold text-neutral-900">{scene.title}</h3>
      <p className="mt-1 text-sm text-neutral-600">{scene.task}</p>

      <dl className="mt-3 space-y-1 text-xs text-neutral-500">
        <div>
          <dt className="inline font-medium text-neutral-600">AI plays: </dt>
          <dd className="inline">
            {scene.persona.name}, {scene.persona.role}
          </dd>
        </div>
        <div>
          <dt className="inline font-medium text-neutral-600">Length: </dt>
          <dd className="inline">{scene.minutes} minutes</dd>
        </div>
      </dl>

      <div className="mt-4 flex items-center gap-2">
        <span className="text-xs font-medium text-neutral-600">Style</span>
        <div className="flex rounded-lg border border-neutral-200 p-0.5" role="group" aria-label="Tutor style">
          {(["kind", "strict"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setStyle(option)}
              aria-pressed={style === option}
              className={
                style === option
                  ? "rounded-md bg-neutral-900 px-2.5 py-1 text-xs font-medium text-white"
                  : "rounded-md px-2.5 py-1 text-xs font-medium text-neutral-600"
              }
            >
              {option === "kind" ? "Kind" : "Strict"}
            </button>
          ))}
        </div>
      </div>

      <Link
        href={`/call/${scene.id}?style=${style}`}
        className="mt-4 inline-flex items-center justify-center rounded-lg bg-neutral-900 px-3 py-2 text-sm font-medium text-white"
      >
        Start
      </Link>
    </article>
  );
}
