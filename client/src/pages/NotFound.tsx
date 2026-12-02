import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

export default function NotFound() {
  const [, setLocation] = useLocation();

  const handleGoHome = () => {
    setLocation("/");
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-paper p-6">
      <div className="max-w-sm">
        <p className="font-display text-6xl leading-none text-ink">404</p>
        <h1 className="mt-4 text-2xl">Página não encontrada</h1>
        <div id="not-found-button-group" className="mt-6">
          <Button variant="outline" onClick={handleGoHome}>
            Voltar ao início
          </Button>
        </div>
      </div>
    </main>
  );
}
