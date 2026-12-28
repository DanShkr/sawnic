import { useEffect, useState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { catalog } from "./library";
const api = window.sawn;
const messages = {
	login: "Проверь имя пользователя и пароль Navidrome.",
	address: "Укажи адрес сервера с https://, имя пользователя и пароль.",
	empty: "Для этой учётной записи нет доступных треков.",
	pages: "Сервер вернул повторяющиеся страницы библиотеки.",
	api: "Navidrome не смог обработать запрос. Проверь доступ к библиотеке.",
	storage: "Не удалось сохранить вход. Попробуй без запоминания пароля.",
};
export function Session({ Player }) {
	const [account, setAccount] = useState({}),
		[data, setData] = useState(null),
		[busy, setBusy] = useState(true),
		[count, setCount] = useState(0),
		[error, setError] = useState("");
	function fail(e) {
		setError(
			messages[e.message.split(" ").at(-1)] ||
				"Не удалось подключиться. Проверь адрес и доступность сервера.",
		);
		setBusy(false);
	}
	async function open(session) {
		setAccount(session);
		if (session.user) {
			const result = await api.load();
			setData(catalog(result));
		}
		setBusy(false);
	}
	async function start(action) {
		setBusy(true);
		setError("");
		setCount(0);
		try {
			await open(await action());
		} catch (e) {
			fail(e);
		}
	}
	useEffect(() => {
		const unsubscribe = api.progress(setCount);
		start(api.restore);
		return unsubscribe;
	}, []);
	function login(e) {
		e.preventDefault();
		const form = new FormData(e.target);
		const input = {
			server: form.get("server"),
			user: form.get("user"),
			password: form.get("password"),
			remember: form.has("remember"),
		};
		e.target.elements.password.value = "";
		start(() => api.connect(input));
	}
	async function logout() {
		try {
			const session = await api.disconnect();
			setAccount(session);
			setData(null);
			setBusy(false);
			setError("");
		} catch (e) {
			fail(e);
		}
	}
	if (data)
		return (
			<Player
				data={data}
				account={account}
				logout={logout}
				reload={() => {
					setData(null);
					start(api.restore);
				}}
			/>
		);
	return (
		<div className="signin">
			<div className="login">
				<div className="brand">
					<span className="wordmark" />
					<span className="musicword">music</span>
				</div>
				{busy ? (
					<div className="wait">
						<LoaderCircle className="spin" />
						<h1>{count ? "Загружаем музыку" : "Подключаемся"}</h1>
						<p>
							{count
								? "Получено треков — " + count.toLocaleString("ru")
								: "Navidrome"}
						</p>
					</div>
				) : account.user ? (
					<>
						<h1>Медиатека</h1>
						<p role="alert">{error}</p>
						<button className="primary" onClick={() => start(api.restore)}>
							Повторить
						</button>
						<button className="link" onClick={logout}>
							Сменить аккаунт
						</button>
					</>
				) : (
					<form onSubmit={login}>
						<h1>Вход в Navidrome</h1>
						<label>
							Сервер
							<input
								required
								name="server"
								type="url"
								defaultValue="https://music.sawn.space"
								autoComplete="url"
							/>
						</label>
						<label>
							Имя пользователя
							<input
								required
								name="user"
								autoFocus
								autoComplete="username"
								spellCheck={false}
							/>
						</label>
						<label>
							Пароль
							<input
								required
								name="password"
								type="password"
								autoComplete="current-password"
							/>
						</label>
						{account.canSave && (
							<label className="remember">
								<input name="remember" type="checkbox" />
								Запомнить на этом устройстве
							</label>
						)}
						{error && <p role="alert">{error}</p>}
						<button className="primary" type="submit">
							Войти <ArrowRight size={18} />
						</button>
					</form>
				)}
			</div>
		</div>
	);
}
