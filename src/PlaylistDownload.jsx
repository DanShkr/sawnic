import { useEffect, useState } from "react";
import { Download, CircleCheck, Trash2 } from "lucide-react";
export function PlaylistDownload({ className, batch, ui }) {
	const [confirm, setConfirm] = useState(false);
	useEffect(() => {
		if (!confirm) return;
		const timer = setTimeout(() => setConfirm(false), 4500);
		return () => clearTimeout(timer);
	}, [confirm]);
	const Icon = batch.done ? (confirm ? Trash2 : CircleCheck) : Download;
	return (
		<button
			className={className}
			disabled={batch.disabled}
			aria-pressed={batch.done}
			onClick={() => {
				if (!batch.done) batch.start();
				else if (!confirm) {
					setConfirm(true);
					return;
				} else batch.remove();
				setConfirm(false);
			}}
		>
			<Icon size={17} />
			{batch.done && confirm ? ui.confirmOffline : batch.label}
		</button>
	);
}
