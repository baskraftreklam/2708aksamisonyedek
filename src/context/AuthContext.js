// src/context/AuthContext.js
import React, { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signOut, deleteUser as fbDeleteUser } from "firebase/auth";
import {
  doc, getDoc, setDoc, updateDoc, collection, query, where,
  getDocs, deleteDoc, serverTimestamp,
} from "firebase/firestore";
import bcrypt from "bcryptjs";

import { db, auth } from "../firebase";

/* ========== Telefon yardımcıları ========== */
function onlyDigits(s = "") { return String(s).replace(/\D+/g, ""); }
function toE164TR(input) {
  if (!input) return "";
  const d = onlyDigits(input);
  if (d.startsWith("905") && d.length === 12) return `+${d}`;
  if (d.startsWith("90")  && d.length === 12) return `+${d}`;
  if (d.startsWith("05")  && d.length === 11) return `+90${d.slice(1)}`;
  if (d.startsWith("5")   && d.length === 10) return `+90${d}`;
  return `+${d}`;
}
function toNormalizedDigitsTR(input) { return onlyDigits(toE164TR(input)); }

/* ========== Local Session (psödo-oturum cache) ========== */
const LS_KEY = "talepify_session_user";
function loadSessionUser() { try { const raw = localStorage.getItem(LS_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; } }
function saveSessionUser(userObj) { try { localStorage.setItem(LS_KEY, JSON.stringify(userObj)); } catch {} }
function clearSessionUser() { try { localStorage.removeItem(LS_KEY); } catch {} }

/* ========== Profil okuma ========== */
async function getUserProfileByUid(uid) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { id: uid, ...snap.data() };
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);

  /* Açılışta local cache'i yükle (Firebase Auth yoksa da görünürlük sağlasın) */
  useEffect(() => {
    const cached = loadSessionUser();
    if (cached && !currentUser) setCurrentUser(cached);
  }, []); // sadece ilk render

  /* Firebase Auth state (varsa) ile senkronize et */
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      try {
        if (user?.uid) {
          const profile = await getUserProfileByUid(user.uid);
          const merged = profile ? {
            ...profile,
            id: user.uid,
            uid: user.uid,
            phoneNumber: user.phoneNumber || profile.phone || "",
            email: profile.email || null,
          } : {
            id: user.uid, uid: user.uid,
            phone: user.phoneNumber || "",
            phoneNormalized: toNormalizedDigitsTR(user.phoneNumber || ""),
            name: "", officeName: "", city: "", role: "user",
            createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
          };
          setCurrentUser(merged);
          saveSessionUser(merged);
        } else {
          // Firebase Auth yoksa cache’i koru
          const cached = loadSessionUser();
          setCurrentUser(cached);
        }
      } catch (e) {
        console.error("Auth state hatası:", e);
        setCurrentUser(loadSessionUser());
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  /* ========== OTP (stub) ========== */
  const sendOtp = async (phoneNumber) => {
    const e164 = toE164TR(phoneNumber);
    return {
      verificationId: "noop",
      confirm: async () => ({ user: { uid: "local-"+Date.now(), phoneNumber: e164 } }),
    };
  };
  const confirmOtp = async (confirmationResult, code) => {
    const cred = await confirmationResult.confirm(code);
    return cred.user;
  };

  /* ========== Telefon+Şifre ile GİRİŞ (psödo-login) ========== */
  const loginWithPhonePassword = async (phoneInput, password) => {
    const usersRef = collection(db, "users");
    const e164 = toE164TR(phoneInput);
    const norm = toNormalizedDigitsTR(phoneInput);

    // telefondan kullanıcıyı bul
    let targetDoc = null;
    try {
      const s1 = await getDocs(query(usersRef, where("phoneNormalized", "==", norm)));
      if (!s1.empty) targetDoc = s1.docs[0];
    } catch {}
    if (!targetDoc) {
      try {
        const s2 = await getDocs(query(usersRef, where("phone", "==", e164)));
        if (!s2.empty) targetDoc = s2.docs[0];
      } catch {}
    }
    if (!targetDoc) throw new Error("Kullanıcı bulunamadı.");

    const data = targetDoc.data();
    const stored = data.password || "";

    // şifreyi doğrula
    const ok = stored.startsWith("$2")
      ? await bcrypt.compare(password || "", stored)
      : stored === (password || "");
    if (!ok) throw new Error("Şifre hatalı.");

    // psödo-oturumu kur
    const userObj = {
      id: targetDoc.id,
      uid: targetDoc.id,
      phone: data.phone || e164,
      phoneNormalized: data.phoneNormalized || norm,
      name: data.name || "",
      officeName: data.officeName || "",
      city: data.city || "",
      role: data.role || "user",
      email: data.email || null,
      profilePicture: data.profilePicture || null,
    };
    setCurrentUser(userObj);
    saveSessionUser(userObj);
    return userObj;
  };

  /* ========== Sadece şifre kontrol ========== */
  const verifyPasswordForPhone = async (phoneInput, password) => {
    const usersRef = collection(db, "users");
    const e164 = toE164TR(phoneInput);
    const norm = toNormalizedDigitsTR(phoneInput);

    const bag = new Map();
    try { (await getDocs(query(usersRef, where("phone", "==", e164)))).forEach(d => bag.set(d.id, d.data())); } catch {}
    try { (await getDocs(query(usersRef, where("phoneNormalized", "==", norm)))).forEach(d => bag.set(d.id, d.data())); } catch {}

    const check = async (stored) => {
      if (!stored) return false;
      if (stored.startsWith("$2")) return await bcrypt.compare(password || "", stored);
      return stored === (password || "");
    };

    for (const d of bag.values()) {
      if (await check(d.password)) return true;
    }
    throw new Error("Şifre hatalı.");
  };

  /* ========== Şifre Sıfırla (telefona göre, oturumsuz) ========== */
  const setPasswordForCurrentUser = async (newPassword, phoneInput) => {
    const e164 = toE164TR(phoneInput);
    const norm = toNormalizedDigitsTR(phoneInput);
    if (!norm) throw new Error("Telefon gerekli.");

    const usersRef = collection(db, "users");

    // aynı telefonu kullanan tüm dokümanları topla
    const matches = [];
    try {
      const s1 = await getDocs(query(usersRef, where("phoneNormalized", "==", norm)));
      s1.forEach(d => matches.push(d));
    } catch (e) {
      console.warn("phoneNormalized sorgusu başarısız:", e);
    }
    try {
      const s2 = await getDocs(query(usersRef, where("phone", "==", e164)));
      s2.forEach(d => { if (!matches.find(m => m.id === d.id)) matches.push(d); });
    } catch (e) {
      console.warn("phone (e164) sorgusu başarısız:", e);
    }

    if (matches.length === 0) throw new Error("Bu telefonla eşleşen kullanıcı bulunamadı.");

    // yeni şifreyi hashle
    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(newPassword, salt);

    // her eşleşen dokümana yaz
    let updatedCount = 0;
    const errors = [];
    for (const d of matches) {
      const uid = d.id;
      const ref = doc(db, "users", uid);
      const payload = {
        password: hashed,
        phone: e164,
        phoneNormalized: norm,
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(ref, payload);
        updatedCount++;
      } catch (e1) {
        console.warn(`updateDoc başarısız (uid=${uid}):`, e1?.message || e1);
        try {
          await setDoc(ref, payload, { merge: true });
          updatedCount++;
        } catch (e2) {
          console.error(`setDoc (merge) başarısız (uid=${uid}):`, e2?.message || e2);
          errors.push({ uid, error: e2?.message || String(e2) });
        }
      }
    }

    if (updatedCount === 0) {
      const firstErr = errors[0]?.error || "Yazma izni yok veya beklenmeyen hata.";
      throw new Error("Şifre güncellenemedi: " + firstErr);
    }

    // opsiyonel: tekrar doğrula
    try {
      const checkSnap = await getDocs(query(usersRef, where("phoneNormalized", "==", norm)));
      const wroteOk = await Promise.all(checkSnap.docs.map(async (docx) => {
        const data = docx.data();
        const stored = data?.password || "";
        return stored && stored.startsWith("$2") ? await bcrypt.compare(newPassword, stored) : false;
      }));
      if (!wroteOk.some(Boolean)) console.warn("Yeni şifre tekrar okunup doğrulanamadı.");
    } catch (e) {
      console.warn("Yazılan şifreyi tekrar kontrol ederken hata:", e?.message || e);
    }

    return true;
  };

  /* ========== Yardımcı: File → (isteğe bağlı küçült) → DataURL ========== */
  async function fileToDataURLResized(file, maxSize = 800, quality = 0.85) {
    // File'ı okuyup img'e çevir
    const dataURL = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });

    // Image element
    const img = await new Promise((res, rej) => {
      const el = new Image();
      el.onload = () => res(el);
      el.onerror = rej;
      el.src = dataURL;
    });

    // Küçültme gerekmiyorsa direkt dön
    const w = img.width, h = img.height;
    if (Math.max(w, h) <= maxSize) return dataURL;

    // Canvas'a çiz ve sıkıştır
    const scale = maxSize / Math.max(w, h);
    const nw = Math.round(w * scale);
    const nh = Math.round(h * scale);
    const canvas = document.createElement("canvas");
    canvas.width = nw; canvas.height = nh;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, nw, nh);

    // JPEG çıktısı (kalite ayarlı)
    return canvas.toDataURL("image/jpeg", quality);
  }

  /* ========== Profil / Hesap ========== */
  // Not: Pseudo-login nedeniyle Storage'a yükleyemiyoruz (yetki hatası). Bu yüzden
  // seçilen resmi tarayıcıda küçültüp Base64 dataURL olarak Firestore'a yazıyoruz.
  const updateUser = async (data = {}, profileImageFileOrUrl) => {
    const uid = currentUser?.uid;
    if (!uid) throw new Error("Oturum bulunamadı.");
    const ref = doc(db, "users", uid);

    // data.profilePicture yanlışlıkla File ise, Firestore'a düşmesin diye kenara al
    let fileFromData = null;
    if (
      data &&
      typeof data.profilePicture === "object" &&
      data.profilePicture &&
      (
        (typeof File !== "undefined" && data.profilePicture instanceof File) ||
        typeof data.profilePicture.size === "number" ||
        typeof data.profilePicture.type === "string"
      )
    ) {
      fileFromData = data.profilePicture;
      delete data.profilePicture;
    }

    // telefon normalize (varsa)
    const next = { ...data };
    if (typeof next.phone === "string" && next.phone) {
      next.phone = toE164TR(next.phone);
      next.phoneNormalized = toNormalizedDigitsTR(next.phone);
    }

    // yüklenecek aday: 2. parametre > data’dan ayrılan dosya
    const candidate = profileImageFileOrUrl ?? fileFromData;

    let profileUrl;
    const isFileLike =
      candidate &&
      typeof candidate === "object" &&
      (
        (typeof File !== "undefined" && candidate instanceof File) ||
        typeof candidate.size === "number" ||
        typeof candidate.type === "string"
      );

    if (isFileLike) {
      // Storage yerine: tarayıcıda küçült → dataURL
      profileUrl = await fileToDataURLResized(candidate, 800, 0.85);
    } else if (typeof candidate === "string" && candidate) {
      // Dış URL verildiyse direkt yaz
      profileUrl = candidate;
    }

    const payload = {
      ...next,
      ...(profileUrl ? { profilePicture: profileUrl } : {}),
      updatedAt: serverTimestamp(),
    };

    await updateDoc(ref, payload);

    const snapshot = await getDoc(ref);
    const merged = { id: uid, uid, ...snapshot.data() };
    setCurrentUser(merged);
    saveSessionUser(merged);
  };

  const deleteAccount = async () => {
    const uid = currentUser?.uid;
    if (!uid) return;
    try { await deleteDoc(doc(db, "users", uid)); } catch {}
    try { await fbDeleteUser(auth.currentUser); } catch {}
    await signOut(auth).catch(() => {});
    clearSessionUser();
    setCurrentUser(null);
  };

  const logout = async () => {
    await signOut(auth).catch(() => {});
    clearSessionUser();
    setCurrentUser(null);
  };

  const isAdmin = currentUser?.role === "admin" || currentUser?.role === "superadmin";

  const value = {
    currentUser, loading, isAdmin,
    // OTP (stub)
    sendOtp, confirmOtp,
    // giriş/çıkış
    loginWithPhonePassword, logout,
    // doğrulama & reset
    verifyPasswordForPhone, setPasswordForCurrentUser,
    // yönetim
    updateUser, deleteAccount,
  };

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
}

export function useAuth() { return useContext(AuthContext); }
