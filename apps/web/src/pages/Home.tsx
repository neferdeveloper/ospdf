import { FilesAndStorage } from "./FilesAndStorage";
import { Hero } from "./Hero";
import { ToolGrid } from "./ToolGrid";

export function Home({ onNeedAuth }: { onNeedAuth: () => void }) {
  return (
    <>
      <Hero onNeedAuth={onNeedAuth} />
      <ToolGrid />
      <FilesAndStorage />
    </>
  );
}
