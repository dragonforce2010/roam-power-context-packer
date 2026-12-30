/**
 * The Blueprint 3 components the lab extensions use. Roam provides them at runtime as
 * `window.Blueprint.Core` (a webpack external); only the props passed are declared.
 * Tests replace the module with test/stubs/blueprint.tsx.
 *
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
declare module "@blueprintjs/core" {
  import type { ChangeEvent, ComponentType, CSSProperties, FocusEvent, KeyboardEvent, MouseEvent, ReactElement, ReactNode, Ref } from "react";

  type Intent = "none" | "primary" | "success" | "warning" | "danger";

  export interface ButtonProps {
    text?: ReactNode;
    icon?: string | ReactElement;
    rightIcon?: string | ReactElement;
    minimal?: boolean;
    small?: boolean;
    large?: boolean;
    outlined?: boolean;
    active?: boolean;
    disabled?: boolean;
    loading?: boolean;
    fill?: boolean;
    intent?: Intent;
    className?: string;
    title?: string;
    type?: "button" | "submit";
    style?: CSSProperties;
    onClick?: (event: MouseEvent<HTMLElement>) => void;
    onMouseDown?: (event: MouseEvent<HTMLElement>) => void;
    children?: ReactNode;
    "aria-label"?: string;
    "aria-pressed"?: boolean;
  }
  export const Button: ComponentType<ButtonProps>;
  export const AnchorButton: ComponentType<ButtonProps & { href?: string; target?: string }>;
  export const ButtonGroup: ComponentType<{ minimal?: boolean; className?: string; fill?: boolean; vertical?: boolean; children?: ReactNode }>;

  export interface DialogProps {
    isOpen: boolean;
    onClose?: () => void;
    title?: ReactNode;
    icon?: string;
    className?: string;
    style?: CSSProperties;
    canOutsideClickClose?: boolean;
    canEscapeKeyClose?: boolean;
    backdropClassName?: string;
    enforceFocus?: boolean;
    autoFocus?: boolean;
    portalClassName?: string;
    children?: ReactNode;
  }
  export const Dialog: ComponentType<DialogProps>;

  export const Menu: ComponentType<{ className?: string; children?: ReactNode }>;
  export interface MenuItemProps {
    text: ReactNode;
    icon?: string;
    label?: ReactNode;
    active?: boolean;
    disabled?: boolean;
    intent?: Intent;
    onClick?: (event: MouseEvent<HTMLElement>) => void;
    shouldDismissPopover?: boolean;
    children?: ReactNode;
  }
  export const MenuItem: ComponentType<MenuItemProps>;
  export const MenuDivider: ComponentType<{ title?: ReactNode }>;

  export interface PopoverProps {
    content: ReactElement;
    position?: string;
    minimal?: boolean;
    className?: string;
    isOpen?: boolean;
    onClose?: () => void;
    children?: ReactNode;
  }
  export const Popover: ComponentType<PopoverProps>;
  export const Tooltip: ComponentType<{ content: ReactNode; position?: string; children?: ReactNode }>;

  export interface InputGroupProps {
    value?: string;
    defaultValue?: string;
    placeholder?: string;
    leftIcon?: string;
    small?: boolean;
    large?: boolean;
    round?: boolean;
    fill?: boolean;
    type?: string;
    className?: string;
    autoFocus?: boolean;
    inputRef?: Ref<HTMLInputElement>;
    rightElement?: ReactElement;
    onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
    onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
    onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
    "aria-label"?: string;
  }
  export const InputGroup: ComponentType<InputGroupProps>;
  export const TextArea: ComponentType<{
    value?: string;
    fill?: boolean;
    rows?: number;
    placeholder?: string;
    className?: string;
    readOnly?: boolean;
    autoFocus?: boolean;
    style?: CSSProperties;
    onChange?: (event: ChangeEvent<HTMLTextAreaElement>) => void;
    onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
    onBlur?: () => void;
    "aria-label"?: string;
  }>;
  export const HTMLSelect: ComponentType<{ value?: string; minimal?: boolean; fill?: boolean; className?: string; options: { value: string; label: string }[]; onChange?: (event: ChangeEvent<HTMLSelectElement>) => void; "aria-label"?: string }>;
  export const Switch: ComponentType<{ checked?: boolean; label?: ReactNode; inline?: boolean; disabled?: boolean; className?: string; onChange?: (event: ChangeEvent<HTMLInputElement>) => void }>;
  export const Checkbox: ComponentType<{ checked?: boolean; label?: ReactNode; inline?: boolean; disabled?: boolean; className?: string; onChange?: (event: ChangeEvent<HTMLInputElement>) => void }>;
  export const Tag: ComponentType<{ minimal?: boolean; round?: boolean; large?: boolean; intent?: Intent; interactive?: boolean; className?: string; onClick?: () => void; onRemove?: () => void; children?: ReactNode }>;
  export const Callout: ComponentType<{ intent?: Intent; icon?: string | null; title?: ReactNode; className?: string; children?: ReactNode }>;
  export const Collapse: ComponentType<{ isOpen: boolean; children?: ReactNode }>;
  export const Icon: ComponentType<{ icon: string; iconSize?: number; size?: number; className?: string; color?: string; title?: string }>;
  export const Spinner: ComponentType<{ size?: number; intent?: Intent }>;
  export const ProgressBar: ComponentType<{ value?: number; intent?: Intent; stripes?: boolean; animate?: boolean; className?: string }>;
  export const NonIdealState: ComponentType<{ icon?: string; title?: ReactNode; description?: ReactNode; action?: ReactElement; children?: ReactNode }>;

  export const Position: { BOTTOM: string; BOTTOM_LEFT: string; BOTTOM_RIGHT: string; TOP: string; LEFT: string; RIGHT: string };
  export const Classes: { DIALOG_BODY: string; DIALOG_FOOTER: string; DIALOG_FOOTER_ACTIONS: string; POPOVER_DISMISS: string; DARK: string };
}
