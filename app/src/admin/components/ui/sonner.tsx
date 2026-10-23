import { Toaster as Sonner, type ToasterProps } from "sonner";
import { CloseGlyph } from "#/admin/components/ui/glyphs";
import { Icon } from "#/admin/components/ui/icon";
import errorIcon from "#/admin/icons/msg_error.png";
import informationIcon from "#/admin/icons/msg_information.png";
import warningIcon from "#/admin/icons/msg_warning.png";

/**
 * Toasts as small Windows 95 windows in the corner: a title bar with a close button, and the
 * message beside its message box icon. They still go by themselves.
 */
const Toaster = ({ ...props }: ToasterProps) => {
	return (
		<Sonner
			theme="light"
			className="toaster group"
			icons={{
				success: <Icon src={informationIcon} large />,
				info: <Icon src={informationIcon} large />,
				warning: <Icon src={warningIcon} large />,
				error: <Icon src={errorIcon} large />,
				close: <CloseGlyph />,
			}}
			toastOptions={{
				unstyled: true,
				classNames: {
					toast:
						"flex w-[var(--width)] items-center gap-3 bg-material px-4 pt-[46px] pb-4 font-sans text-foreground bevel-raised before:absolute before:top-1.5 before:right-1.5 before:left-1.5 before:h-7 before:bg-title-bar before:pl-1.5 before:leading-7 before:font-bold before:text-title-bar-foreground before:content-['20th_Century_Flicks']",
					icon: "shrink-0",
					content: "min-w-0 flex-1",
					closeButton:
						"absolute top-[9px] right-2 left-auto inline-flex h-[22px] w-6 items-center justify-center bg-material text-foreground bevel-raised outline-none focus-visible:focus-dotted active:bevel-pressed",
				},
			}}
			{...props}
		/>
	);
};

export { Toaster };
