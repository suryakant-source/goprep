import Link from "next/link";
import { defaultStyleFor, groupScenes } from "@/lib/scenes/grouping";
import { listScenes } from "@/lib/scenes";
import { SceneCard } from "./SceneCard";

export default function ScenesPage() {
  const groups = groupScenes(listScenes());

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-neutral-900">Practice scenes</h1>
        <Link href="/history" className="text-sm text-neutral-600 underline">
          Your calls
        </Link>
      </div>
      <p className="mt-1 text-sm text-neutral-600">
        Pick a scene, choose how strict the AI should be, and start talking.
      </p>

      {groups.map((group) => (
        <section key={group.track} className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
            {group.title}
          </h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.scenes.map((scene) => (
              <SceneCard key={scene.id} scene={scene} defaultStyle={defaultStyleFor(scene.track)} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
