export function RecentSwitch({ ui, albums, onChange }) {
	return (
		<div className="recentSwitch" role="group" aria-label={ui.recent}>
			{["songs", "albums"].map((key) => (
				<button
					key={key}
					type="button"
					aria-pressed={albums === (key === "albums")}
					onClick={() => onChange(key === "albums")}
				>
					{ui[key]}
				</button>
			))}
		</div>
	);
}
