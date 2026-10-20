import { cn } from "cn";
import type * as React from "react";

/**
 * A picture set into the window as Windows 95 sinks a field: white, behind a bevel two steps deep,
 * or one for a picture as small as a thumbnail. The bevel is the frame's, around the picture, as a
 * picture would paint over one of its own.
 */
function PictureFrame({
	small = false,
	className,
	...props
}: React.ComponentProps<"span"> & { small?: boolean }) {
	return (
		<span
			data-slot="picture-frame"
			className={cn(
				"block shrink-0 bg-canvas",
				small ? "p-0.5 bevel-status" : "p-1 bevel-field",
				className,
			)}
			{...props}
		/>
	);
}

export { PictureFrame };
