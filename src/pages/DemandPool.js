import React, { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { findMatches } from '../utils/matchingLogic';
import PortfolioCard from '../components/PortfolioCard';
import { FaPhone, FaBuilding, FaMapMarkerAlt, FaCompressArrowsAlt, FaRegBuilding, FaRegClone, FaTag, FaBed } from 'react-icons/fa';
import moment from 'moment';
import 'moment/locale/tr';
import './DemandPool.css';

moment.locale('tr');

/* === Havuz kartı === */
const PoolRequestCard = ({ request, myProperties }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const myMatches = findMatches(request, myProperties);

  if (myMatches.length === 0) return null;

  const requestedNeighborhoods = (request.locations && request.locations.length > 0)
    ? request.locations.join(', ')
    : 'Belirtilmemiş';

  return (
    <div className="request-card">
      <div className="request-card-header">
        <div className="agent-info">
          <img
            src={request.agentPicture || `https://ui-avatars.com/api/?name=${encodeURIComponent(request.agentName || 'Danışman')}&background=E9ECEF&color=2d3748`}
            alt={request.agentName || 'Danışman'}
            className="agent-picture"
          />
          <div>
            <h3 className="agent-name">{request.agentName || 'Danışman'}</h3>
            <div className="agent-contact-info">
              <span><FaPhone /> {request.agentPhone || 'Belirtilmemiş'}</span>
              <span><FaBuilding /> {request.agentOfficeName || 'Ofis Belirtilmemiş'}</span>
            </div>
          </div>
        </div>
        <div className="listing-status-badge">{request.propertyType}</div>
      </div>

      <div className="request-details-grid extended">
        <div className="request-detail-item">
          <strong><FaTag /> Bütçe Aralığı:</strong>
          <span>En Fazla {new Intl.NumberFormat('tr-TR').format(request.maxBudget || 0)} ₺</span>
        </div>
        <div className="request-detail-item">
          <strong><FaCompressArrowsAlt /> Metrekare:</strong>
          <span>{request.minSqMeters || '?'} - {request.maxSqMeters || '?'} m²</span>
        </div>
        {request.roomCount && (
          <div className="request-detail-item">
            <strong><FaBed/> Oda Sayısı:</strong>
            <span>{request.roomCount}</span>
          </div>
        )}
        {requestedNeighborhoods && (
          <div className="request-detail-item">
            <strong><FaMapMarkerAlt /> Tercih Edilen Mahalleler:</strong>
            <span>{requestedNeighborhoods}</span>
          </div>
        )}
        {request.buildingAge && (
          <div className="request-detail-item">
            <strong><FaRegBuilding /> Bina Yaşı:</strong>
            <span>...</span>
          </div>
        )}
        {request.floor && (
          <div className="request-detail-item">
            <strong><FaRegClone /> Kat Aralığı:</strong>
            <span>...</span>
          </div>
        )}
      </div>

      <div className="matching-section">
        <span className="match-count my-matches">{myMatches.length} Eşleşen Portföyünüz Bulundu</span>
        <button onClick={() => setIsExpanded(!isExpanded)} className="view-matches-btn">
          {isExpanded ? 'Gizle' : 'Portföyleri Gör'}
        </button>
      </div>

      <div className={`matches-container ${isExpanded ? 'expanded' : ''}`}>
        <div className="matches-grid">
          {myMatches.map(property => (
            <PortfolioCard key={property.id} property={property} />
          ))}
        </div>
      </div>
    </div>
  );
};

/* === Ana Havuz sayfası === */
function DemandPool({ requests, properties }) {
  const { currentUser } = useAuth();

  const myId = String(currentUser?.uid || currentUser?.id || '');
  const { myProperties, poolRequests } = useMemo(() => {
    if (!requests || !properties || !myId) {
      return { myProperties: [], poolRequests: [] };
    }

    // Danışmanın portföyleri (yayında olanları öne al)
    const mine = properties.filter(p =>
      String(p.ownerId) === myId
    );

    // Havuz: publishToPool === true ve talebi başka bir danışman oluşturmuş olmalı
    const pool = requests.filter(req =>
      req.publishToPool === true && String(req.agentId || '') !== myId
    );

    return { myProperties: mine, poolRequests: pool };
  }, [requests, properties, myId]);

  // Tarihe göre gruplama (Bugün / Bu Hafta / Daha Eski)
  const categorizedRequests = useMemo(() => {
    const today = [], thisWeek = [], older = [];
    poolRequests.forEach(request => {
      const matches = findMatches(request, myProperties);
      if (matches.length === 0) return;

      const d = request.createdAt ? moment(request.createdAt) : moment(); // createdAt yoksa "şimdi" say
      if (d.isSame(moment(), 'day')) today.push(request);
      else if (d.isSame(moment(), 'week')) thisWeek.push(request);
      else older.push(request);
    });
    return { today, thisWeek, older };
  }, [poolRequests, myProperties]);

  const hasAny =
    categorizedRequests.today.length > 0 ||
    categorizedRequests.thisWeek.length > 0 ||
    categorizedRequests.older.length > 0;

  if (!hasAny) {
    return (
      <div className="no-requests">
        Portföylerinizle eşleşen ve havuzda yayınlanan bir müşteri talebi bulunmuyor.
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ marginBottom: 20 }}>Müşteri Talep Havuzu</h1>
      <div className="demand-pool-container">
        {categorizedRequests.today.length > 0 && (
          <section className="demand-group">
            <h2 className="demand-group-title">Bugün Eklenen Talepler</h2>
            {categorizedRequests.today.map(request => (
              <PoolRequestCard key={request.id} request={request} myProperties={myProperties} />
            ))}
          </section>
        )}

        {categorizedRequests.thisWeek.length > 0 && (
          <section className="demand-group">
            <h2 className="demand-group-title">Bu Hafta Eklenen Talepler</h2>
            {categorizedRequests.thisWeek.map(request => (
              <PoolRequestCard key={request.id} request={request} myProperties={myProperties} />
            ))}
          </section>
        )}

        {categorizedRequests.older.length > 0 && (
          <section className="demand-group">
            <h2 className="demand-group-title">Daha Eski Talepler</h2>
            {categorizedRequests.older.map(request => (
              <PoolRequestCard key={request.id} request={request} myProperties={myProperties} />
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

export default DemandPool;
