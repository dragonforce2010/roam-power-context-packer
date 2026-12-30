/**
 * Plain-HTML stand-ins for the Blueprint components Roam provides at runtime.
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import React from "react";

type Props = Record<string, unknown> & { children?: React.ReactNode };
const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : (value as React.ReactNode) ?? null);

export const Button = ({ text: label, children, onClick, onMouseDown, title, active, className, disabled, icon, ...rest }: Props) =>
  React.createElement(
    "button",
    {
      type: "button",
      onClick: onClick as () => void,
      onMouseDown: onMouseDown as () => void,
      title: title as string,
      className: className as string,
      disabled: disabled as boolean,
      "data-icon": typeof icon === "string" ? icon : undefined,
      "data-active": active ? "true" : undefined,
      "aria-label": rest["aria-label"] as string,
      "aria-pressed": rest["aria-pressed"] as boolean,
    },
    text(label),
    children,
  );
export const AnchorButton = Button;
export const ButtonGroup = ({ children, className }: Props) => React.createElement("div", { className: `bp3-button-group ${(className as string) ?? ""}` }, children);
export const Dialog = ({ isOpen, title, children, onClose, className }: Props) =>
  isOpen ? React.createElement("div", { role: "dialog", className: className as string, "data-title": typeof title === "string" ? title : undefined }, React.createElement("button", { type: "button", className: "stub-close", onClick: onClose as () => void }), title && typeof title !== "string" ? (title as React.ReactNode) : null, children) : null;
export const Menu = ({ children, className }: Props) => React.createElement("ul", { role: "menu", className: className as string }, children);
export const MenuItem = ({ text: label, onClick, active, disabled, children }: Props) =>
  React.createElement("li", { role: "menuitem", onClick: disabled ? undefined : (onClick as () => void), "data-active": active ? "true" : undefined, "aria-disabled": disabled ? "true" : undefined }, text(label), children);
export const MenuDivider = ({ title }: Props) => React.createElement("li", { role: "separator" }, text(title));
export const Popover = ({ content, children, isOpen }: Props) => React.createElement("div", { className: "stub-popover" }, children, isOpen === false ? null : (content as React.ReactNode));
export const Tooltip = ({ children }: Props) => React.createElement(React.Fragment, null, children);
export const InputGroup = ({ value, defaultValue, placeholder, onChange, onKeyDown, onBlur, inputRef, type, className, autoFocus, ...rest }: Props) =>
  React.createElement("input", {
    value: value as string,
    defaultValue: defaultValue as string,
    placeholder: placeholder as string,
    type: (type as string) ?? "text",
    className: className as string,
    autoFocus: autoFocus as boolean,
    ref: inputRef as React.Ref<HTMLInputElement>,
    onChange: onChange as () => void,
    onKeyDown: onKeyDown as () => void,
    onBlur: onBlur as () => void,
    "aria-label": rest["aria-label"] as string,
  });
export const TextArea = ({ value, onChange, onKeyDown, onBlur, readOnly, placeholder, className, ...rest }: Props) =>
  React.createElement("textarea", { value: value as string, onChange: onChange as () => void, onKeyDown: onKeyDown as () => void, onBlur: onBlur as () => void, readOnly: readOnly as boolean, placeholder: placeholder as string, className: className as string, "aria-label": rest["aria-label"] as string });
export const HTMLSelect = ({ value, options, onChange, ...rest }: Props) =>
  React.createElement(
    "select",
    { value: value as string, onChange: onChange as () => void, "aria-label": rest["aria-label"] as string },
    (options as { value: string; label: string }[]).map((o) => React.createElement("option", { key: o.value, value: o.value }, o.label)),
  );
const control =
  (role: string) =>
  ({ checked, label, onChange, disabled }: Props) =>
    React.createElement("label", { "data-role": role }, React.createElement("input", { type: "checkbox", checked: checked as boolean, disabled: disabled as boolean, onChange: onChange as () => void }), text(label));
export const Switch = control("switch");
export const Checkbox = control("checkbox");
export const Tag = ({ children, onClick, className }: Props) => React.createElement("span", { onClick: onClick as () => void, className: className as string }, children);
export const Callout = ({ title, children, className }: Props) => React.createElement("div", { role: "note", className: className as string }, text(title), children);
export const Collapse = ({ isOpen, children }: Props) => (isOpen ? React.createElement("div", null, children) : null);
export const Icon = () => null;
export const Spinner = () => React.createElement("span", { className: "stub-spinner" });
export const ProgressBar = ({ value }: Props) => React.createElement("progress", { value: value as number });
export const NonIdealState = ({ title, description, action, children }: Props) => React.createElement("div", { className: "stub-non-ideal" }, text(title), text(description), action as React.ReactNode, children);
export const Position = { BOTTOM: "bottom", BOTTOM_LEFT: "bottom-left", BOTTOM_RIGHT: "bottom-right", TOP: "top", LEFT: "left", RIGHT: "right" };
export const Classes = { DIALOG_BODY: "bp3-dialog-body", DIALOG_FOOTER: "bp3-dialog-footer", DIALOG_FOOTER_ACTIONS: "bp3-dialog-footer-actions", POPOVER_DISMISS: "bp3-popover-dismiss", DARK: "bp3-dark" };
