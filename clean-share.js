// NAME: Spotify Link Cleaner
// DESCRIPTION: Automatically cleans Spotify links when copied by removing tracking parameters and unnecessary URL prefixes.
// VERSION: 1.0.0
// AUTHOR: justttapo (https://x.com/justttapo)
// SOURCE: https://github.com/apolololo/spotify-link-cleaner
// Copyright (c) 2026 justttapo (apolololo). All rights reserved. See LICENSE.

(function cleanShare() {
	"use strict";

	const VERSION = "1.0.0";
	const prevFirst = window.SpotifyLinkCleaner || window.CleanShare;
	if (prevFirst?.aware) {
		const prevVer = String(prevFirst.version || "");
		const prevList = Array.isArray(prevFirst.seenVersions) ? prevFirst.seenVersions : [prevVer].filter(Boolean);
		const allSeen = Array.from(new Set([...prevList, VERSION]));
		if (prevVer === VERSION) {
			// A second evaluation of the same build is safely ignored above the hook setup.
			// It is not proof of a second installation, so do not report it as a conflict.
			prevFirst.instanceCount = Math.max(1, Number(prevFirst.instanceCount) || 1) + 1;
			prevFirst.seenVersions = allSeen;
			window.cleanShareConflict = null;
			return;
		}
		try { prevFirst.suspend?.(); } catch {}
		window.cleanShareConflict = null;
		window.cleanShareTakeover = true;
	}
	const LOG = [];
	const logLine = (level, args) => {
		try {
			const text = args.map((a) => {
				if (a instanceof Error) return `${a.name}: ${a.message}${a.stack ? " @ " + String(a.stack).split("\n")[1]?.trim() : ""}`;
				if (typeof a === "string") return a;
				try { return JSON.stringify(a); } catch { return String(a); }
			}).join(" ").slice(0, 260);
			LOG.push(`${new Date().toISOString().slice(11, 19)} ${level} ${text}`);
			if (LOG.length > 40) LOG.shift();
		} catch {}
	};
	const log = {
		error: (...a) => { logLine("ERROR", a); console.error(...a); },
		warn: (...a) => { logLine("WARN", a); console.warn(...a); }
	};

	if (!window.cleanShareListen) {
		window.cleanShareListen = true;
		const onFail = (e) => {
			const m = String(e.error?.stack || e.reason?.stack || e.filename || "");
			if (/cleanShare|clean-share/i.test(m)) logLine("UNCAUGHT", [e.error || e.reason || e.message]);
		};
		window.addEventListener("error", onFail);
		window.addEventListener("unhandledrejection", onFail);
	}

	const getS = () => window.Spicetify || {};
	const REPO_URL = "https://github.com/apolololo/spotify-link-cleaner";
	const RAW_URL = "https://raw.githubusercontent.com/apolololo/spotify-link-cleaner/main/";

	const PREFIX = "clean-share:";
	const releaseUrl = () => RAW_URL + "clean-share.js";
	const mirrorUrl = () => "https://cdn.jsdelivr.net/gh/apolololo/spotify-link-cleaner@main/clean-share.js";
	const hasVersion = (code, v) => new RegExp(`^// VERSION: ${String(v).replace(/\./g, "\\.")}\\s*$`, "m").test(code);

	const isNewer = (a, b) => {
		const pa = String(a || "0").split(".").map(Number);
		const pb = String(b || "0").split(".").map(Number);
		for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
			const x = pa[i] || 0, y = pb[i] || 0;
			if (x > y) return true;
			if (x < y) return false;
		}
		return false;
	};

	const isNewerVersion = (candidate, current) => {
		const a = String(candidate || "0").split(".").map(Number);
		const b = String(current || "0").split(".").map(Number);
		for (let i = 0; i < Math.max(a.length, b.length); i++) {
			const left = a[i] || 0;
			const right = b[i] || 0;
			if (left !== right) return left > right;
		}
		return false;
	};

	const store = {
		get: (k) => { try { return localStorage.getItem(PREFIX + k); } catch { return null; } },
		set: (k, v) => { try { localStorage.setItem(PREFIX + k, String(v)); } catch {} },
		del: (k) => { try { localStorage.removeItem(PREFIX + k); } catch {} }
	};

	const detectLang = () => {
		const saved = store.get("lang");
		if (saved === "fr" || saved === "en") return saved;
		const loc = String(getS().Locale?.getLocale?.() || navigator.language || "en").toLowerCase();
		return loc.startsWith("fr") ? "fr" : "en";
	};
	let lang = detectLang();
	const t = (fr, en) => (lang === "fr" ? fr : en);

	function cleanSpotifyUrl(raw) {
		if (typeof raw !== "string") return raw;
		const trimmed = raw.trim();
		try {
			const url = new URL(trimmed);
			if ((url.protocol !== "https:" && url.protocol !== "http:") || url.hostname.toLowerCase() !== "open.spotify.com") return raw;
			let modified = false;

			const trackingKeys = new Set([
				"si", "nd", "dlsi", "context", "pt", "dl_branch", "referrer", "flow_ctx", "sp_cid",
				"fbclid", "gclid", "igshid", "mc_cid", "mc_eid", "ref_src", "feature"
			]);
			for (const key of Array.from(url.searchParams.keys())) {
				const normalized = key.toLowerCase();
				if (trackingKeys.has(normalized) || normalized.startsWith("utm_")) {
					url.searchParams.delete(key);
					modified = true;
				}
			}

			if (url.searchParams.has("t")) {
				url.searchParams.delete("t");
				modified = true;
			}

			{
				const locale = url.pathname.match(/^\/intl-[a-z]{2,3}(?:-[a-z]{2}|-[0-9]{3})?(?=\/|$)/i);
				if (locale) {
					url.pathname = url.pathname.slice(locale[0].length) || "/";
					modified = true;
				}
			}

			if (!modified) return raw;
			const result = url.toString();
			return result;
		} catch {
			return raw;
		}
	}

	let active = true;
	let origWriteText = null;
	let wrappedWriteText = null;
	let writeTextOwner = null;
	let origWrite = null;
	let wrappedWrite = null;
	let writeOwner = null;
	let origCopy = null;
	let wrappedCopy = null;
	let copyOwner = null;
	let origShowNotification = null;
	let wrappedShowNotification = null;
	let notificationOwner = null;
	let nativeToastObserver = null;
	let lastCleanedCopyAt = 0;

	const markCleanedCopy = () => { lastCleanedCopyAt = Date.now(); };
	const isRecentCleanedCopy = () => Date.now() - lastCleanedCopyAt < 3000;
	const copyToastText = () => t("Lien Spotify nettoyé et copié ✓", "Spotify link cleaned and copied ✓");
	const isNativeCopyToast = (value) => {
		if (typeof value !== "string") return false;
		const normalized = value.replace(/<[^>]*>/g, " ")
			.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
			.toLowerCase().replace(/[\s\u00a0]+/g, " ").trim();
		return /(?:link|lien).*(?:copied|copie)|(?:copied|copie).*(?:clipboard|presse papiers)/i.test(normalized);
	};
	const customizeNativeCopyToast = (value) => {
		if (!isRecentCleanedCopy() || !isNativeCopyToast(value)) return value;
		lastCleanedCopyAt = 0;
		return copyToastText();
	};
	const onDocumentCopy = (e) => {
		if (!active) return;
		try {
			const existing = e.clipboardData?.getData("text/plain");
			const selection = String(window.getSelection?.() || "");
			const activeValue = document.activeElement && "value" in document.activeElement
				? String(document.activeElement.value || "") : "";
			const candidate = existing || selection || activeValue;
			if (!candidate || !/^https?:\/\/open\.spotify\.com(?:\/|$)/i.test(candidate.trim())) return;
			const cleaned = cleanSpotifyUrl(candidate);
			if (cleaned !== candidate && e.clipboardData) {
				e.preventDefault();
				e.stopImmediatePropagation?.();
				e.clipboardData.setData("text/plain", cleaned);
				e.clipboardData.setData("text/uri-list", cleaned);
				markCleanedCopy();
			}
		} catch (error) {
			log.warn("[SpotifyLinkCleaner] copy event", error);
		}
	};

	function installHooks() {
		const spicetify = getS();

		if (notificationOwner && notificationOwner !== spicetify) {
			try { if (notificationOwner.showNotification === wrappedShowNotification) notificationOwner.showNotification = origShowNotification; } catch {}
			origShowNotification = wrappedShowNotification = notificationOwner = null;
		}
		if (typeof spicetify.showNotification === "function" && !wrappedShowNotification) {
			const original = spicetify.showNotification;
			const wrapper = function (...args) {
				args[0] = customizeNativeCopyToast(args[0]);
				return original.apply(spicetify, args);
			};
			try {
				spicetify.showNotification = wrapper;
				if (spicetify.showNotification === wrapper) {
					origShowNotification = original;
					wrappedShowNotification = wrapper;
					notificationOwner = spicetify;
				}
			} catch (error) { log.warn("[SpotifyLinkCleaner] notification hook unavailable", error); }
		}

		const clipboard = navigator.clipboard;
		if (clipboard && typeof clipboard.writeText === "function" && !wrappedWriteText) {
			const original = clipboard.writeText;
			const wrapper = function (text) {
				const output = active ? cleanSpotifyUrl(text) : text;
				if (output !== text) markCleanedCopy();
				return original.call(clipboard, output);
			};
			try {
				clipboard.writeText = wrapper;
				if (clipboard.writeText === wrapper) {
					origWriteText = original;
					wrappedWriteText = wrapper;
					writeTextOwner = clipboard;
				}
			} catch (error) { log.warn("[SpotifyLinkCleaner] clipboard.writeText hook unavailable", error); }
		}

		if (clipboard && typeof clipboard.write === "function" && !wrappedWrite) {
			const original = clipboard.write;
			const wrapper = async function (items) {
				if (!active || !Array.isArray(items) || typeof ClipboardItem === "undefined") {
					return original.call(clipboard, items);
				}
					try {
					let changed = false;
					const converted = await Promise.all(items.map(async (item) => {
						if (!item?.types?.includes("text/plain")) return item;
						const blob = await item.getType("text/plain");
						const rawText = await blob.text();
						const cleaned = cleanSpotifyUrl(rawText);
						if (cleaned === rawText) return item;
						changed = true;
						const data = {};
						for (const type of item.types) {
							data[type] = (type === "text/plain" || type === "text/uri-list")
								? new Blob([cleaned], { type })
								: await item.getType(type);
						}
						return new ClipboardItem(data);
					}));
					if (changed) markCleanedCopy();
					return original.call(clipboard, converted);
				} catch (error) {
					log.warn("[SpotifyLinkCleaner] clipboard.write conversion", error);
					return original.call(clipboard, items);
				}
			};
			try {
				clipboard.write = wrapper;
				if (clipboard.write === wrapper) {
					origWrite = original;
					wrappedWrite = wrapper;
					writeOwner = clipboard;
				}
			} catch (error) { log.warn("[SpotifyLinkCleaner] clipboard.write hook unavailable", error); }
		}

		const clipApi = getS().Platform?.ClipboardAPI;
		if (copyOwner && copyOwner !== clipApi) {
			try { if (copyOwner.copy === wrappedCopy) copyOwner.copy = origCopy; } catch {}
			origCopy = wrappedCopy = copyOwner = null;
		}
		if (clipApi && typeof clipApi.copy === "function" && !wrappedCopy) {
			const original = clipApi.copy;
			const wrapper = function (value) {
				const output = active ? cleanSpotifyUrl(value) : value;
				if (output !== value) markCleanedCopy();
				return original.call(clipApi, output);
			};
			try {
				clipApi.copy = wrapper;
				if (clipApi.copy === wrapper) {
					origCopy = original;
					wrappedCopy = wrapper;
					copyOwner = clipApi;
				}
			} catch (error) { log.warn("[SpotifyLinkCleaner] Spicetify clipboard hook unavailable", error); }
		}
	}

	function startNativeToastObserver() {
		if (nativeToastObserver || typeof MutationObserver !== "function") return;
		const root = document.documentElement || document.body;
		if (!root) return;
		const replaceText = (node) => {
			if (!node) return;
			if (node.nodeType === 3) {
				const updated = customizeNativeCopyToast(node.nodeValue);
				if (updated !== node.nodeValue) node.nodeValue = updated;
				return;
			}
			const children = node.childNodes;
			if (children) for (let i = 0; i < children.length; i++) replaceText(children[i]);
		};
		nativeToastObserver = new MutationObserver((records) => {
			if (!isRecentCleanedCopy()) return;
			for (const record of records) {
				if (record.type === "characterData") replaceText(record.target);
				for (const node of record.addedNodes || []) replaceText(node);
			}
		});
		nativeToastObserver.observe(root, { subtree: true, childList: true, characterData: true });
	}

	function removeHooks() {
		active = false;
		document.removeEventListener("copy", onDocumentCopy, true);
		try { if (writeTextOwner?.writeText === wrappedWriteText) writeTextOwner.writeText = origWriteText; } catch {}
		try { if (writeOwner?.write === wrappedWrite) writeOwner.write = origWrite; } catch {}
		try { if (copyOwner?.copy === wrappedCopy) copyOwner.copy = origCopy; } catch {}
		try { if (notificationOwner?.showNotification === wrappedShowNotification) notificationOwner.showNotification = origShowNotification; } catch {}
		nativeToastObserver?.disconnect();
		nativeToastObserver = null;
		origShowNotification = wrappedShowNotification = notificationOwner = null;
		origWriteText = wrappedWriteText = writeTextOwner = null;
		origWrite = wrappedWrite = writeOwner = null;
		origCopy = wrappedCopy = copyOwner = null;
	}

	document.addEventListener("copy", onDocumentCopy, true);
	installHooks();
	startNativeToastObserver();
	let hookAttempts = 0;
	const hookGuard = setInterval(() => {
		if (!active) { clearInterval(hookGuard); return; }
		installHooks();
		hookAttempts += 1;
		const nativeReady = !navigator.clipboard?.writeText || Boolean(wrappedWriteText);
		const spotifyReady = !getS().Platform?.ClipboardAPI?.copy || Boolean(wrappedCopy);
		const notificationReady = !getS().showNotification || Boolean(wrappedShowNotification);
		if ((nativeReady && spotifyReady && notificationReady) || hookAttempts >= 30) clearInterval(hookGuard);
	}, 1000);

	const hashText = (str) => {
		let h = 2166136261;
		for (let i = 0; i < str.length; i++) {
			h ^= str.charCodeAt(i);
			h = Math.imul(h, 16777619);
		}
		return (h >>> 0).toString(16);
	};

	const ownBuild = () => hashText(String(cleanShare).replace(/\r\n/g, "\n"));
	const bodyOf = (code) => {
		const start = code.indexOf("function cleanShare()");
		const end = code.lastIndexOf("})();");
		return start < 0 || end < start ? code : code.slice(start, end + 1);
	};

	async function fetchText(url) {
		const res = await fetch(url + (url.includes("?") ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" });
		if (!res.ok) throw new Error("HTTP " + res.status);
		return res.text();
	}

	async function remoteCode() {
		try { return await fetchText(releaseUrl()); }
		catch { return await fetchText(mirrorUrl()); }
	}

	async function releaseInfo() {
		const raw = await fetchText(RAW_URL + "version.json");
		return JSON.parse(raw);
	}

	function knownRelease() {
		try {
			const info = JSON.parse(store.get("available"));
			if (info?.build && (isNewerVersion(info.version, VERSION) || (info.version === VERSION && info.build !== ownBuild()))) return info;
		} catch {}
		return null;
	}
	let latestRelease = knownRelease();

	async function findUpdate() {
		const code = await remoteCode();
		const version = code.match(/^\/\/ VERSION: (\d+\.\d+\.\d+)\s*$/m)?.[1];
		if (!version) throw new Error("Unexpected file");
		if (version !== VERSION && !isNewerVersion(version, VERSION)) {
			store.del("available");
			return null;
		}
		const build = hashText(bodyOf(code).replace(/\r\n/g, "\n"));
		if (version === VERSION && build === ownBuild()) {
			store.del("available");
			return null;
		}
		const info = await releaseInfo().catch(() => null);
		const notes = info?.pending || {};
		const found = { version, build, changelog: notes.changelog, fixes: notes.fixes };
		store.set("available", JSON.stringify(found));
		return found;
	}

	async function lookForUpdate() {
		try {
			const info = await findUpdate();
			latestRelease = info || knownRelease();
			return latestRelease ? "available" : "latest";
		} catch (e) {
			log.warn("[SpotifyLinkCleaner] update check", e);
			return "error";
		}
	}

	const UPDATE_STYLE_ID = "clean-share-update-style";
	let updateDialogOpen = false;

	function showUpdatePrompt() {
		if (updateDialogOpen || !document.body) return;
		const remindAt = Number(store.get("remindAt") || 0);
		if (remindAt > Date.now()) return;
		try { if (sessionStorage.getItem("clean-share-dismissed-build") === latestRelease?.build) return; } catch {}
		updateDialogOpen = true;
		const style = document.createElement("style");
		style.id = UPDATE_STYLE_ID;
		style.textContent = `
		#cs-update-backdrop{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:18px;font-family:var(--font-family,CircularSp,sans-serif)}
		#cs-update-dialog{width:min(420px,100%);background:var(--spice-card,#282828);color:var(--spice-text,#fff);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:22px;box-shadow:0 18px 55px rgba(0,0,0,.45)}
		#cs-update-dialog h2{font-size:18px;margin:0 0 8px}#cs-update-dialog p{font-size:14px;line-height:1.5;color:var(--spice-subtext,#b3b3b3);margin:0 0 18px}
		#cs-update-dialog .csu-actions{display:flex;flex-wrap:wrap;gap:8px}#cs-update-dialog button{border:0;border-radius:999px;padding:9px 14px;font-weight:600;cursor:pointer;background:rgba(255,255,255,.12);color:inherit}#cs-update-dialog button:focus-visible{outline:2px solid var(--spice-button,#1ed760);outline-offset:3px}#cs-update-dialog .csu-primary{background:var(--spice-button,#1ed760);color:var(--spice-button-text,#000)}
		#cs-update-dialog .csu-remind{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}#cs-update-dialog .csu-remind button{font-size:12px;padding:7px 10px}
		`;
		document.head?.appendChild(style);
		const backdrop = document.createElement("div");
		backdrop.id = "cs-update-backdrop";
		const dialog = document.createElement("section");
		dialog.id = "cs-update-dialog";
		dialog.setAttribute("role", "dialog");
		dialog.setAttribute("aria-modal", "true");
		dialog.setAttribute("aria-labelledby", "cs-update-title");
		const title = document.createElement("h2");
		title.id = "cs-update-title";
		title.textContent = t("Une mise à jour de Spotify Link Cleaner est disponible", "A Spotify Link Cleaner update is available");
		const description = document.createElement("p");
		description.textContent = t(`Une mise à jour de Spotify Link Cleaner (${latestRelease?.version || VERSION}) est disponible. Tu peux l'installer maintenant ou choisir quand être prévenu à nouveau.`, `A Spotify Link Cleaner update (${latestRelease?.version || VERSION}) is available. You can install it now or choose when to be reminded.`);
		const actions = document.createElement("div");
		actions.className = "csu-actions";
		const close = () => {
			backdrop.remove();
			style.remove();
			updateDialogOpen = false;
			try { sessionStorage.setItem("clean-share-dismissed-build", latestRelease?.build || ""); } catch {}
		};
		const update = document.createElement("button");
		update.className = "csu-primary";
		update.textContent = t("Ouvrir GitHub", "Open GitHub");
		update.addEventListener("click", () => { store.set("remindAt", Date.now() + 86400000); close(); window.open(REPO_URL, "_blank", "noopener,noreferrer"); });
		const later = document.createElement("button");
		later.textContent = t("Plus tard", "Later");
		later.addEventListener("click", () => { store.set("remindAt", Date.now() + 86400000); close(); });
		actions.append(update, later);
		const remind = document.createElement("div");
		remind.className = "csu-remind";
		const addReminder = (label, delay) => {
			const button = document.createElement("button");
			button.textContent = label;
			button.addEventListener("click", () => { store.set("remindAt", delay === 0 ? 0 : Date.now() + delay); close(); });
			remind.appendChild(button);
		};
		addReminder(t("Au prochain lancement", "Next launch"), 0);
		addReminder(t("Demain", "Tomorrow"), 86400000);
		addReminder(t("Dans 7 jours", "In 7 days"), 7 * 86400000);
		dialog.append(title, description, actions, remind);
		backdrop.appendChild(dialog);
		backdrop.addEventListener("click", (event) => { if (event.target === backdrop) later.click(); });
		document.body.appendChild(backdrop);
		update.focus();
	}

	async function checkForStartupUpdate() {
		const status = await lookForUpdate();
		if (status === "available" && latestRelease) showUpdatePrompt();
	}

	// No settings panel or toolbar button: Spotify Link Cleaner runs silently in the background.
	setTimeout(checkForStartupUpdate, 5000);

	const publicApi = {
		version: VERSION,
		clean: cleanSpotifyUrl,
		aware: true,
		suspend: () => {
			clearInterval(hookGuard);
			removeHooks();
			document.getElementById("cs-update-backdrop")?.remove();
			document.getElementById(UPDATE_STYLE_ID)?.remove();
		}
	};
	window.SpotifyLinkCleaner = publicApi;
	window.CleanShare = publicApi; // Backward-compatible alias for previous installations.
})();
