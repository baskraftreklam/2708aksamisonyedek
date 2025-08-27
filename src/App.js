// src/App.js
import React, { useState, useEffect } from "react";
import { BrowserRouter as Router, Route, Routes } from "react-router-dom";

import SeedMega from "./pages/SeedMega";
import Header from "./components/Header";
import PortfolioList from "./pages/PortfolioList";
import PortfolioDetail from "./pages/PortfolioDetail";
import AddPortfolio from "./pages/AddPortfolio";
import LoginPage from "./pages/LoginPage";
import Profil from "./pages/Profil";
import EditProfile from "./pages/EditProfile";
import ProtectedRoute from "./components/ProtectedRoute";
import SuperAdminRoute from "./components/SuperAdminRoute";
import { AuthProvider, useAuth } from "./context/AuthContext";

import mockData from "./data/db.json";
import RequestList from "./pages/RequestList";
import Calendar from "./pages/Calendar";
import RequestForm from "./pages/RequestForm";
import KayitOl from "./pages/KayitOl";
import DemandPool from "./pages/DemandPool";
import Abonelik from "./pages/Abonelik";
import Paketler from "./pages/Paketler";
import Odeme from "./pages/Odeme";
import AdminPanel from "./pages/AdminPanel";
import SifremiUnuttum from "./pages/SifremiUnuttum"; // kullanıyorsan dursun

import moment from "moment";

import "./utils/fixLeafletIcon";
import "./index.css";

import { db } from "./firebase";
import {
  collection,
  getDocs,
  addDoc,
  doc,
  deleteDoc,
  updateDoc,
  query,
  orderBy,
  serverTimestamp,
  getDoc,
} from "firebase/firestore";

/* ===== Kısa Başarı Popup Bileşeni ===== */
function SuccessModalShort({ open, text = "Portföy kaydedilmiştir.", onClose }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-dark" onClick={(e) => e.stopPropagation()}>
        <div className="checkmark">
          <div className="checkmark_circle"></div>
          <div className="checkmark_stem"></div>
          <div className="checkmark_kick"></div>
        </div>
        <h3 className="modal-title" style={{ marginTop: 8 }}>{text}</h3>
      </div>
    </div>
  );
}

function AppContent() {
  const { currentUser } = useAuth();

  const [properties, setProperties] = useState([]);
  const [users, setUsers] = useState(mockData.users || []);
  const [requests, setRequests] = useState(mockData.requests || []);
  const [appointments, setAppointments] = useState(mockData.appointments || []);

  // ✅ Kısa başarı popup state
  const [savePop, setSavePop] = useState({ open: false, text: "" });

  // --- Firestore'dan portföyleri çek ---
  const fetchProperties = async () => {
    try {
      const colRef = collection(db, "talepifyproje");
      const qRef = query(colRef, orderBy("createdAt", "desc"));
      const snap = await getDocs(qRef);
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setProperties(list);
    } catch (err) {
      console.error("Portföyleri çekerken hata:", err);
      try {
        const snap = await getDocs(collection(db, "talepifyproje"));
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setProperties(list);
      } catch (e2) {
        console.error("Portföy fallback okuma hatası:", e2);
      }
    }
  };

  useEffect(() => {
    fetchProperties();
  }, []);

  // --- SİL ---
  const handleDeletePortfolio = async (id) => {
    if (!id) return;
    if (!window.confirm("Bu portföyü kalıcı olarak silmek istediğinizden emin misiniz?")) return;
    try {
      await deleteDoc(doc(db, "talepifyproje", String(id)));
      await fetchProperties();
    } catch (err) {
      console.error("Silme hatası:", err);
      alert("Portföy silinirken hata oluştu.");
    }
  };

  // --- EKLE ---
  const handleAddPortfolio = async (newPortfolio) => {
    try {
      const owner = (currentUser && (currentUser.uid || currentUser.id)) || null;
      const dataToSave = {
        ...newPortfolio,
        ownerId: newPortfolio?.ownerId ?? owner,
        isPublished:
          typeof newPortfolio?.isPublished === "boolean" ? newPortfolio.isPublished : true,
        createdAt: serverTimestamp(),
      };
      await addDoc(collection(db, "talepifyproje"), dataToSave);
      await fetchProperties();

      // ✅ Kısa başarı popup (Yeni portföy)
      setSavePop({ open: true, text: "Yeni portföy kaydedilmiştir." });
      setTimeout(() => setSavePop({ open: false, text: "" }), 1200);
    } catch (err) {
      console.error("Ekleme hatası:", err);
      alert("Portföy eklenirken bir hata oluştu.");
    }
  };

  // --- GÜNCELLE (senin AddPortfolio imzasına uyumlu: (id, data)) ---
  const handleUpdatePortfolio = async (id, updatedData) => {
    try {
      if (!id) {
        console.error("handleUpdatePortfolio: id eksik", id, updatedData);
        alert("Güncelleme yapılamadı: Kayıt id'si bulunamadı.");
        return;
      }
      const payload = { ...updatedData };
      if (payload.hasOwnProperty("createdAt")) delete payload.createdAt;

      await updateDoc(doc(db, "talepifyproje", String(id)), payload);
      await fetchProperties();

      // ✅ Kısa başarı popup (Güncelleme)
      setSavePop({ open: true, text: "Portföy kaydedilmiştir." });
      setTimeout(() => setSavePop({ open: false, text: "" }), 1200);
    } catch (err) {
      console.error("Güncelleme hatası:", err);
      alert("Portföy güncellenirken hata oluştu.");
    }
  };

  // --- PROFİLDE GİZLE/YAYINLA (isPublished toggle) ---
  const handleTogglePortfolioVisibility = async (id) => {
    try {
      const ref = doc(db, "talepifyproje", String(id));
      const snap = await getDoc(ref);
      if (!snap.exists()) return;

      const current = snap.data();
      const currPublished = current?.isPublished === true;
      const next = !currPublished;

      await updateDoc(ref, { isPublished: next });

      setProperties((prev) =>
        prev.map((p) =>
          String(p.id) === String(id) ? { ...p, isPublished: next } : p
        )
      );

      await fetchProperties();
    } catch (err) {
      console.error("Görünürlük güncellenemedi:", err);
      alert("Görünürlük güncellenemedi.");
    }
  };

  // --- TALEP EKLE (RequestForm -> onAddRequest) ---
  // Not: RequestForm’u Firestore’a yazacak şekilde de verdiğim için,
  // burada local state'i kullanmak zorunda değilsin. Mevcut kullanımını bozmayayım diye bıraktım.
  const handleAddRequest = (newRequestData) => {
    const requestWithId = {
      ...newRequestData,
      id: Date.now(),
      createdAt: Date.now(),
      status: "Yeni",
      agentId: currentUser ? (currentUser.uid || currentUser.id) : null,
      agentName: currentUser ? currentUser.name : "Misafir",
      agentPicture: currentUser ? currentUser.profilePicture : null,
      agentPhone: currentUser ? currentUser.phone : null,
      agentOfficeName: currentUser ? currentUser.officeName : null,
      publishToPool: !!newRequestData.publishToPool,
    };
    setRequests((prev) => [requestWithId, ...prev]);
  };

  const handleUpdateRequestStatus = (requestId, newStatus) => {
    setRequests((prevRequests) =>
      prevRequests.map((req) => (req.id === requestId ? { ...req, status: newStatus } : req))
    );
  };

  const handleAddAppointment = (newAppointment) => {
    setAppointments((prev) => [...prev, { ...newAppointment, id: Date.now() }]);
  };

  return (
    <Router>
      <Header />

      {/* ✅ Global kısa başarı popup */}
      <SuccessModalShort
        open={savePop.open}
        text={savePop.text}
        onClose={() => setSavePop({ open: false, text: "" })}
      />

      <main className="container">
        <Routes>
          {/* ===== PUBLIC ROUTES ===== */}
          <Route
            path="/"
            element={
              <PortfolioList
                // Anasayfada yalnızca yayınlananları göstermek istersen:
                // properties={properties.filter(p => p.isPublished !== false)}
                properties={properties}
                onDeletePortfolio={handleDeletePortfolio}
              />
            }
          />
          <Route
            path="/portfolio/:id"
            element={<PortfolioDetail properties={properties} users={users} />}
          />
          <Route path="/admin/login" element={<LoginPage />} />
          <Route path="/talep-et" element={<RequestForm onAddRequest={handleAddRequest} />} />
          <Route path="/kayit-ol" element={<KayitOl />} />
          <Route path="/sifremi-unuttum" element={<SifremiUnuttum />} />
          <Route path="/seed-mega" element={<SeedMega />} />

          {/* ===== PROTECTED ROUTES ===== */}
          <Route
            path="/profil"
            element={
              <ProtectedRoute>
                <Profil
                  properties={properties}
                  onDeletePortfolio={handleDeletePortfolio}
                  onToggleVisibility={handleTogglePortfolioVisibility}
                />
              </ProtectedRoute>
            }
          />

          <Route path="/profil/duzenle" element={<ProtectedRoute><EditProfile /></ProtectedRoute>} />
          <Route path="/profil/abonelik" element={<ProtectedRoute><Abonelik /></ProtectedRoute>} />
          <Route path="/paketler" element={<ProtectedRoute><Paketler /></ProtectedRoute>} />
          <Route path="/odeme/:paketAdi" element={<ProtectedRoute><Odeme /></ProtectedRoute>} />

          <Route
            path="/super-admin"
            element={
              <SuperAdminRoute>
                <AdminPanel
                  users={users}
                  onExtendSubscription={(userId) => {
                    if (window.confirm("Bu kullanıcının aboneliğini 1 ay uzatmak istediğinizden emin misiniz?")) {
                      setUsers((prevUsers) =>
                        prevUsers.map((user) => {
                          if (user.id === userId && user.subscription) {
                            const newEndDate = moment(user.subscription.endDate).add(1, "month").toISOString();
                            return { ...user, subscription: { ...user.subscription, status: "active", endDate: newEndDate } };
                          }
                          return user;
                        })
                      );
                      alert("Abonelik başarıyla uzatıldı.");
                    }
                  }}
                  onDeleteUser={(userId) => {
                    if (window.confirm("Bu kullanıcıyı ve tüm portföylerini kalıcı olarak silmek istediğinizden emin misiniz? Bu işlem geri alınamaz.")) {
                      setUsers((prevUsers) => prevUsers.filter((user) => user.id !== userId));
                      setProperties((prevProps) => prevProps.filter((prop) => prop.ownerId !== userId));
                      alert("Kullanıcı ve portföyleri başarıyla silindi.");
                    }
                  }}
                />
              </SuperAdminRoute>
            }
          />

          <Route
            path="/talepler"
            element={
              <ProtectedRoute>
                <RequestList
                  requests={requests}
                  properties={properties}
                  onUpdateRequestStatus={handleUpdateRequestStatus}
                />
              </ProtectedRoute>
            }
          />

          {/* ✅ Talep Havuzu: SADECE kayıtlı kullanıcılar görebilir */}
          <Route
            path="/talep-havuzu"
            element={
              <ProtectedRoute>
                {/* DemandPool Firestore'dan kendi verisini çekiyor — props gerekmiyor */}
                <DemandPool />
              </ProtectedRoute>
            }
          />

          <Route
            path="/takvim"
            element={
              <ProtectedRoute>
                <Calendar
                  appointments={appointments}
                  onAddAppointment={handleAddAppointment}
                />
              </ProtectedRoute>
            }
          />

          <Route
            path="/add"
            element={
              <ProtectedRoute>
                <AddPortfolio onAddPortfolio={handleAddPortfolio} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/edit/:id"
            element={
              <ProtectedRoute>
                <AddPortfolio
                  properties={properties}
                  onUpdatePortfolio={handleUpdatePortfolio}
                />
              </ProtectedRoute>
            }
          />
        </Routes>
      </main>
    </Router>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
