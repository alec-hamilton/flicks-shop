import { Forbidden } from "@react95/icons/Forbidden";
import { InfoBubble } from "@react95/icons/InfoBubble";
import { Warning } from "@react95/icons/Warning";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { CloseGlyph } from "#/components/ui/glyphs";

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
				success: <MessageIcon icon={InfoBubble} />,
				info: <MessageIcon icon={InfoBubble} />,
				warning: <MessageIcon icon={Warning} />,
				error: <MessageIcon icon={Forbidden} />,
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

function MessageIcon({
	icon: Icon,
}: {
	icon: typeof InfoBubble | typeof Warning | typeof Forbidden;
}) {
	return <Icon variant="32x32_4" width={32} height={32} aria-hidden="true" />;
}

export { Toaster };
