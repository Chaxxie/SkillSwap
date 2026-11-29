import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "./ui/input";
import { cn } from "./ui/utils";

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type" | "id"> & {
  id: string;
  fieldName?: string;
};

export function PasswordInput({ id, fieldName = "password", className, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="relative">
      <Input {...props} id={id} type={visible ? "text" : "password"} className={cn(className, "pr-12")} />
      <button
        type="button"
        aria-label={`${visible ? "Hide" : "Show"} ${fieldName}`}
        aria-controls={id}
        aria-pressed={visible}
        onMouseDown={event => {
          if (event.currentTarget.ownerDocument.activeElement?.id === id) event.preventDefault();
        }}
        onClick={() => setVisible(previous => !previous)}
        className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-xl text-blue-600 hover:bg-blue-100/60 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-400 dark:hover:bg-blue-950 dark:hover:text-blue-200 dark:focus-visible:outline-blue-400"
      >
        <Icon className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
