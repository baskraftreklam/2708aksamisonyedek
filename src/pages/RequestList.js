// src/pages/RequestList.jsx
import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { findMatches } from '../utils/matchingLogic';
import PortfolioCard from '../components/PortfolioCard';
import { 
  FaChevronDown, FaChevronUp, FaMapMarkerAlt, FaTag, FaBed, FaUserCircle, 
  FaPhoneAlt, FaBuilding, FaRulerCombined, FaStickyNote 
} from 'react-icons/fa';
import './RequestList.css'; 

// KART BİLEŞENİ
const RequestCard = ({ request, allProperties, onUpdateRequestStatus }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditingStatus, setIsEditingStatus] = useState(false);

  const matchingProperties = useMemo(() => findMatches(request, allProperties), [request, allProperties]);
  const statusOptions = ["Yeni", "İşlemde", "Sonuçlandı", "İptal"];
  const statusClass = `status-${(request.status || '').toLowerCase()}`;

  const handleStatusUpdate = (newStatus) => {
    onUpdateRequestStatus(request.id, newStatus);
    setIsEditingStatus(false);
  };

  return (
    <div className="new-request-card">
      <div className="card-main-info" onClick={() => setIsExpanded(!isExpanded)}>
        <div className="card-title">
          <FaUserCircle className="title-icon" />
          <h4>{request.clientName || 'İsimsiz Müşteri'} - ({request.propertyType} Talebi)</h4>
        </div>
        <div className="card-summary">
          <span><FaMapMarkerAlt /> {request.locations?.join(', ') || 'Konum Belirtilmedi'}</span>
          <span><FaTag /> Maks. {new Intl.NumberFormat('tr-TR').format(request.maxBudget || 0)} ₺</span>
        </div>
        <div className="card-controls">
          <div className="status-container" onClick={(e) => e.stopPropagation()}>
            <div 
              className={`status-badge ${statusClass}`} 
              onClick={() => setIsEditingStatus(!isEditingStatus)}
            >
              {request.status} <FaChevronDown size={10} style={{ marginLeft: 5 }}/>
            </div>
            {isEditingStatus && (
              <div className="status-options">
                {statusOptions.map(opt => (
                  <button key={opt} onClick={() => handleStatusUpdate(opt)}>{opt}</button>
                ))}
              </div>
            )}
          </div>
          <button className="expand-button">{isExpanded ? <FaChevronUp /> : <FaChevronDown />}</button>
        </div>
      </div>

      <div className={`card-expanded-content ${isExpanded ? 'expanded' : ''}`}>
        <div className="details-section">
          <h5>Talep Detayları</h5>
          <div className="details-grid">
            <p><FaUserCircle /> <strong>Müşteri:</strong> {request.clientName || '-'}</p>
            <p><FaPhoneAlt /> <strong>Telefon:</strong> {request.clientPhone || '-'}</p>
            <p><FaBuilding /> <strong>Tipi:</strong> {request.propertyType || '-'}</p>
            <p><FaBed /> <strong>Oda:</strong> {request.roomCount || '-'}</p>
            <p><FaRulerCombined /> <strong>m²:</strong> {request.minSqMeters || '-'} - {request.maxSqMeters || '-'}</p>
            <p><FaStickyNote /> <strong>Not:</strong> {request.notes || '-'}</p>
          </div>
        </div>

        <div className="matches-section">
          <h5>Eşleşen Portföyler ({matchingProperties.length})</h5>
          {matchingProperties.length > 0 ? (
            <div className="matches-grid">
              {matchingProperties.map(property => <PortfolioCard key={property.id} property={property} />)}
            </div>
          ) : (
            <p className="no-matches-text">Bu taleple eşleşen bir portföyünüz bulunmuyor.</p>
          )}
        </div>
      </div>
    </div>
  );
};

// ANA SAYFA BİLEŞENİ
function RequestList({ requests, properties, onUpdateRequestStatus }) {
  const { currentUser } = useAuth();

  const { myRequests, activeRequests, completedRequests } = useMemo(() => {
    if (!requests || !currentUser) {
      return { myRequests: [], activeRequests: [], completedRequests: [] };
    }
    const mine = requests.filter(req => (req.agentId === (currentUser.uid || currentUser.id)));
    const active = mine.filter(req => req.status === 'Yeni' || req.status === 'İşlemde');
    const completed = mine.filter(req => req.status === 'Sonuçlandı' || req.status === 'İptal');
    return { myRequests: mine, activeRequests: active, completedRequests: completed };
  }, [requests, currentUser]);

  if (myRequests.length === 0) {
    return (
      <div className="no-requests-container">
        <h2>Müşteri Taleplerim</h2>
        <p>Henüz oluşturulmuş bir müşteri talebiniz bulunmuyor.</p>
        <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
          <Link to="/talep-et" className="create-request-button">İlk Talebini Oluştur</Link>
          {/* 👇 Talep Havuzu’na giden buton */}
          <Link to="/talep-havuzu" className="create-request-button" style={{ background:'#6c757d' }}>
            Talep Havuzu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="request-list-page">
      <div className="page-header">
        <h1>Müşteri Taleplerim</h1>
        <div style={{ display:'flex', gap:10 }}>
          <Link to="/talep-et" className="create-request-button">Yeni Talep Ekle +</Link>
          {/* 👇 Talep Havuzu’na giden kısa yol */}
          <Link to="/talep-havuzu" className="create-request-button" style={{ background:'#6c757d' }}>
            Talep Havuzu
          </Link>
        </div>
      </div>

      <div className="request-section">
        <h2>Aktif Talepler ({activeRequests.length})</h2>
        {activeRequests.length > 0 ? (
          activeRequests.map(request => (
            <RequestCard
              key={request.id}
              request={request}
              allProperties={properties}
              onUpdateRequestStatus={onUpdateRequestStatus}
            />
          ))
        ) : (
          <p>Aktif bir talebiniz bulunmuyor.</p>
        )}
      </div>

      <div className="request-section">
        <h2>Tamamlanmış Talepler ({completedRequests.length})</h2>
        {completedRequests.length > 0 ? (
          completedRequests.map(request => (
            <RequestCard
              key={request.id}
              request={request}
              allProperties={properties}
              onUpdateRequestStatus={onUpdateRequestStatus}
            />
          ))
        ) : (
          <p>Tamamlanmış bir talebiniz bulunmuyor.</p>
        )}
      </div>
    </div>
  );
}

export default RequestList;
