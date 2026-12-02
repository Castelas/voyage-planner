import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      toastOptions={{
        classNames: {
          toast: "rounded-none! border-2! border-ink! bg-paper-2! text-ink! shadow-card! font-sans!",
          description: "text-ink-3!",
          error: "border-error!",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
