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
			} else if (cleaned === candidate) {
				lastCleanedCopyAt = 0;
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
				else lastCleanedCopyAt = 0;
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
					else lastCleanedCopyAt = 0;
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
				else lastCleanedCopyAt = 0;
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
		try {
			const previous = JSON.parse(store.get("available") || "null");
			if (previous?.build && previous.build !== build) {
				store.del("remindAt");
				store.del("remindNextLaunch");
			}
		} catch {}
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
	let updateDialogKeyHandler = null;
	let previousBodyOverflow = "";

	function closeUpdatePrompt() {
		const backdrop = document.getElementById("cs-update-backdrop");
		backdrop?.remove();
		document.getElementById(UPDATE_STYLE_ID)?.remove();
		if (updateDialogKeyHandler) document.removeEventListener("keydown", updateDialogKeyHandler, true);
		updateDialogKeyHandler = null;
		if (updateDialogOpen && document.body) document.body.style.overflow = previousBodyOverflow;
		updateDialogOpen = false;
	}

	function triggerFileDownload(code) {
		const blob = new Blob([code], { type: "text/javascript;charset=utf-8" });
		const objectUrl = URL.createObjectURL(blob);
		const link = document.createElement("a");
		link.href = objectUrl;
		link.download = "clean-share.js";
		link.style.display = "none";
		document.body.appendChild(link);
		link.click();
		link.remove();
		setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
	}

	function showUpdatePrompt() {
		if (updateDialogOpen || !document.body || !latestRelease) return;
		const remindNext = store.get("remindNextLaunch") === "1";
		const remindAt = Number(store.get("remindAt") || 0);
		if (!remindNext && remindAt > Date.now()) return;
		if (remindNext) store.del("remindNextLaunch");
		updateDialogOpen = true;

		const style = document.createElement("style");
		style.id = UPDATE_STYLE_ID;
		style.textContent = `
		#cs-update-backdrop{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:18px;font-family:var(--font-family,CircularSp,sans-serif)}
		#cs-update-dialog{width:min(440px,100%);max-height:calc(100vh - 36px);overflow:auto;background:var(--spice-card,#282828);color:var(--spice-text,#fff);border:1px solid rgba(255,255,255,.14);border-radius:16px;padding:24px;box-shadow:0 20px 70px rgba(0,0,0,.55)}
		#cs-update-dialog h2{font-size:19px;line-height:1.3;margin:0 0 10px;font-weight:700}
		#cs-update-dialog p{font-size:14px;line-height:1.55;color:var(--spice-subtext,#b3b3b3);margin:0 0 18px;white-space:pre-line}
		#cs-update-dialog .csu-actions{display:grid;grid-template-columns:1fr;gap:9px}
		#cs-update-dialog button{width:100%;min-height:42px;border:0;border-radius:999px;padding:10px 15px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;background:rgba(255,255,255,.11);color:inherit;transition:background .15s ease,transform .15s ease}
		#cs-update-dialog button:hover{background:rgba(255,255,255,.18)}
		#cs-update-dialog button:active{transform:scale(.99)}
		#cs-update-dialog button:focus-visible{outline:2px solid var(--spice-button,#1ed760);outline-offset:3px}
		#cs-update-dialog button:disabled{opacity:.6;cursor:wait}
		#cs-update-dialog .csu-primary{background:var(--spice-button,#1ed760);color:var(--spice-button-text,#000)}
		#cs-update-dialog .csu-primary:hover{filter:brightness(1.06)}
		#cs-update-dialog .csu-footnote{font-size:11px;line-height:1.45;margin:14px 0 0;color:var(--spice-subtext,#a7a7a7)}
		#cs-update-dialog code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--spice-text,#fff);background:rgba(255,255,255,.09);padding:2px 5px;border-radius:4px}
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
		title.textContent = t("Une mise à jour est disponible", "An update is available");
		const description = document.createElement("p");
		description.textContent = t(
			"Une nouvelle mise à jour de Spotify Link Cleaner est disponible.\nChoisis quand télécharger le fichier de mise à jour.",
			"A new Spotify Link Cleaner build is available.\nChoose when to download the update file."
		);
		const actions = document.createElement("div");
		actions.className = "csu-actions";
		const update = document.createElement("button");
		update.className = "csu-primary";
		update.textContent = t("Mettre à jour", "Update now");
		const nextLaunch = document.createElement("button");
		nextLaunch.textContent = t("Me le rappeler au prochain lancement", "Remind me next launch");
		const tomorrow = document.createElement("button");
		tomorrow.textContent = t("Me le rappeler demain", "Remind me tomorrow");
		const threeDays = document.createElement("button");
		threeDays.textContent = t("Me le rappeler dans 3 jours", "Remind me in 3 days");
		const footnote = document.createElement("p");
		footnote.className = "csu-footnote";
		footnote.textContent = t(
			"La mise à jour sera téléchargée directement. Pour une installation manuelle, remplace ensuite clean-share.js dans le dossier Extensions et exécute spicetify apply. Spotify doit être relancé pour charger le nouveau fichier.",
			"The update file will be downloaded directly. For a manual install, replace clean-share.js in your Extensions folder, run spicetify apply, then restart Spotify to load it."
		);

		const remember = (when) => {
			store.del("remindAt");
			store.del("remindNextLaunch");
			if (when === "next") store.set("remindNextLaunch", "1");
			if (when === "tomorrow") store.set("remindAt", Date.now() + 24 * 60 * 60 * 1000);
			if (when === "three-days") store.set("remindAt", Date.now() + 3 * 24 * 60 * 60 * 1000);
			closeUpdatePrompt();
		};

		update.addEventListener("click", async () => {
			if (update.disabled) return;
			update.disabled = true;
			update.textContent = t("Téléchargement…", "Downloading…");
			try {
				const code = await remoteCode();
				const match = code.match(/^\/\/ VERSION: (\d+\.\d+\.\d+)\s*$/m);
				if (!match) throw new Error("Invalid update file");
				const downloadedBuild = hashText(bodyOf(code).replace(/\r\n/g, "\n"));
				if (match[1] !== latestRelease.version || downloadedBuild !== latestRelease.build) throw new Error("The published file changed. Please retry.");
				triggerFileDownload(code);
				title.textContent = t("Fichier de mise à jour téléchargé", "Update file downloaded");
				description.textContent = t(
					"Remplace le fichier clean-share.js dans ton dossier Spicetify Extensions, puis exécute cette commande et relance Spotify :\n\nspicetify apply",
					"Replace clean-share.js in your Spicetify Extensions folder, then run this command and restart Spotify:\n\nspicetify apply"
				);
				actions.replaceChildren();
				const copyCommand = document.createElement("button");
				copyCommand.textContent = t("Copier spicetify apply", "Copy spicetify apply");
				copyCommand.addEventListener("click", async () => {
					try { await navigator.clipboard.writeText("spicetify apply"); copyCommand.textContent = t("Commande copiée ✓", "Command copied ✓"); }
					catch { copyCommand.textContent = "spicetify apply"; }
				});
				const done = document.createElement("button");
				done.className = "csu-primary";
				done.textContent = t("Terminer", "Done");
				done.addEventListener("click", () => { store.del("available"); store.del("remindAt"); store.del("remindNextLaunch"); closeUpdatePrompt(); });
				actions.append(copyCommand, done);
				footnote.textContent = t("Le téléchargement est terminé. L'extension ne peut pas remplacer elle-même un fichier local ni exécuter Spicetify à ta place.", "The download is complete. The extension cannot replace a local file or run Spicetify commands on your behalf.");
			} catch (error) {
				log.warn("[SpotifyLinkCleaner] update download", error);
				update.disabled = false;
				update.textContent = t("Réessayer le téléchargement", "Retry download");
				description.textContent = t("Le téléchargement a échoué. Vérifie ta connexion puis réessaie, ou choisis un rappel.", "The download failed. Check your connection and retry, or choose a reminder.");
			}
		});
		nextLaunch.addEventListener("click", () => remember("next"));
		tomorrow.addEventListener("click", () => remember("tomorrow"));
		threeDays.addEventListener("click", () => remember("three-days"));
		actions.append(update, nextLaunch, tomorrow, threeDays);
		dialog.append(title, description, actions, footnote);
		backdrop.appendChild(dialog);
		backdrop.addEventListener("click", (event) => {
			// Deliberately do not dismiss on clicks outside the dialog: a choice is required.
			if (event.target === backdrop) { event.preventDefault(); event.stopPropagation(); }
		});
		updateDialogKeyHandler = (event) => {
			if (!updateDialogOpen) return;
			if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); return; }
			if (event.key !== "Tab") return;
			const focusable = Array.from(dialog.querySelectorAll("button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex='-1'])"));
			if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
			const first = focusable[0], last = focusable[focusable.length - 1];
			if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
			else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
		};
		document.addEventListener("keydown", updateDialogKeyHandler, true);
		previousBodyOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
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
			closeUpdatePrompt();
			document.getElementById("cs-update-backdrop")?.remove();
			document.getElementById(UPDATE_STYLE_ID)?.remove();
		}
	};
	window.SpotifyLinkCleaner = publicApi;
	window.CleanShare = publicApi; // Backward-compatible alias for previous installations.
})();
