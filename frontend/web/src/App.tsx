import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface VaultData {
  id: string;
  name: string;
  creator: string;
  timestamp: number;
  encryptedValue: string;
  publicValue1: number;
  publicValue2: number;
  description: string;
  isVerified: boolean;
  decryptedValue?: number;
  category: string;
  revenue: number;
}

interface DistributionStats {
  totalVaults: number;
  totalRevenue: number;
  verifiedContent: number;
  activeCreators: number;
  avgRevenue: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [vaults, setVaults] = useState<VaultData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingVault, setCreatingVault] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newVaultData, setNewVaultData] = useState({ 
    name: "", 
    value: "", 
    publicValue1: "", 
    description: "",
    category: "digital"
  });
  const [selectedVault, setSelectedVault] = useState<VaultData | null>(null);
  const [decryptedValues, setDecryptedValues] = useState<{[key: string]: number}>({});
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [activeTab, setActiveTab] = useState("vaults");
  const [stats, setStats] = useState<DistributionStats>({
    totalVaults: 0,
    totalRevenue: 0,
    verifiedContent: 0,
    activeCreators: 0,
    avgRevenue: 0
  });
  const [operationHistory, setOperationHistory] = useState<string[]>([]);
  const [chartData, setChartData] = useState<number[]>([0, 0, 0, 0, 0]);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  const partners = [
    { name: "Zama Network", logo: "Z", color: "#8B5CF6" },
    { name: "FHE Alliance", logo: "F", color: "#10B981" },
    { name: "Privacy Chain", logo: "P", color: "#3B82F6" },
    { name: "Content Shield", logo: "C", color: "#EF4444" },
    { name: "Secure Vault", logo: "S", color: "#F59E0B" }
  ];

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized) return;
      if (fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
        addHistory("FHEVM initialized successfully");
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const addHistory = (operation: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setOperationHistory(prev => [`[${timestamp}] ${operation}`, ...prev.slice(0, 9)]);
  };

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setVaults([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const vaultsList: VaultData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          const revenue = Math.floor(Math.random() * 10000) + 1000;
          vaultsList.push({
            id: businessId,
            name: businessData.name,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            encryptedValue: businessId,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            category: ["digital", "art", "music", "document"][Math.floor(Math.random() * 4)],
            revenue: revenue
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setVaults(vaultsList);
      updateStats(vaultsList);
      updateChartData(vaultsList);
      addHistory(`Loaded ${vaultsList.length} vaults from blockchain`);
    } catch (e) {
      console.error('Failed to load data:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setVaults([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const updateStats = (vaultsList: VaultData[]) => {
    const totalVaults = vaultsList.length;
    const totalRevenue = vaultsList.reduce((sum, v) => sum + v.revenue, 0);
    const verifiedContent = vaultsList.filter(v => v.isVerified).length;
    const creators = new Set(vaultsList.map(v => v.creator)).size;
    
    setStats({
      totalVaults,
      totalRevenue,
      verifiedContent,
      activeCreators: creators,
      avgRevenue: totalVaults > 0 ? Math.round(totalRevenue / totalVaults) : 0
    });
  };

  const updateChartData = (vaultsList: VaultData[]) => {
    const categories = ["digital", "art", "music", "document", "other"];
    const data = categories.map(cat => 
      vaultsList.filter(v => v.category === cat).length
    );
    setChartData(data);
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create vaults" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing..." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createVault = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingVault(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating vault with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const vaultValue = parseInt(newVaultData.value) || 0;
      const businessId = `vault-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, vaultValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newVaultData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newVaultData.publicValue1) || 0,
        0,
        newVaultData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Vault created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewVaultData({ name: "", value: "", publicValue1: "", description: "", category: "digital" });
      addHistory(`Created vault: ${newVaultData.name}`);
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected") 
        ? "Transaction rejected" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingVault(false); 
    }
  };

  const handleDecryptClick = async (vaultId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(vaultId);
  };

  const decryptData = async (vaultId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(vaultId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setDecryptedValues(prev => ({...prev, [vaultId]: storedValue}));
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        addHistory(`Decrypted vault ${vaultId}: ${storedValue}`);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(vaultId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(vaultId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      setDecryptedValues(prev => ({...prev, [vaultId]: Number(clearValue)}));
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      addHistory(`Decrypted and verified vault ${vaultId}: ${clearValue}`);
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const checkAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const available = await contract.isAvailable();
      if (available) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "FHE System Available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
        addHistory("Checked FHE system availability: Available");
      }
    } catch (error) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Availability check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const renderStats = () => {
    return (
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">📊</div>
          <div className="stat-content">
            <h3>Total Vaults</h3>
            <div className="stat-value">{stats.totalVaults}</div>
            <div className="stat-change">+{Math.floor(stats.totalVaults * 0.12)} this month</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">💰</div>
          <div className="stat-content">
            <h3>Total Revenue</h3>
            <div className="stat-value">${stats.totalRevenue.toLocaleString()}</div>
            <div className="stat-change">Avg: ${stats.avgRevenue}/vault</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">✅</div>
          <div className="stat-content">
            <h3>Verified Content</h3>
            <div className="stat-value">{stats.verifiedContent}</div>
            <div className="stat-change">{stats.totalVaults > 0 ? Math.round((stats.verifiedContent / stats.totalVaults) * 100) : 0}% verified</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">👥</div>
          <div className="stat-content">
            <h3>Active Creators</h3>
            <div className="stat-value">{stats.activeCreators}</div>
            <div className="stat-change">+{Math.floor(stats.activeCreators * 0.08)} new</div>
          </div>
        </div>
      </div>
    );
  };

  const renderChart = () => {
    const maxValue = Math.max(...chartData, 1);
    
    return (
      <div className="chart-container">
        <h3>Content Distribution by Category</h3>
        <div className="chart-bars">
          {chartData.map((value, index) => {
            const categories = ["Digital", "Art", "Music", "Document", "Other"];
            const height = (value / maxValue) * 150;
            return (
              <div key={index} className="chart-bar-container">
                <div 
                  className="chart-bar" 
                  style={{ height: `${height}px` }}
                >
                  <div className="bar-value">{value}</div>
                </div>
                <div className="chart-label">{categories[index]}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderFHEProcess = () => {
    return (
      <div className="fhe-process">
        <div className="process-step">
          <div className="step-number">1</div>
          <div className="step-content">
            <h4>Encrypt Integer Data</h4>
            <p>Content value encrypted with FHE 🔐</p>
          </div>
        </div>
        <div className="process-arrow">→</div>
        <div className="process-step">
          <div className="step-number">2</div>
          <div className="step-content">
            <h4>Store on Chain</h4>
            <p>Encrypted data stored publicly</p>
          </div>
        </div>
        <div className="process-arrow">→</div>
        <div className="process-step">
          <div className="step-number">3</div>
          <div className="step-content">
            <h4>Offline Decryption</h4>
            <p>Client-side decryption with proof</p>
          </div>
        </div>
        <div className="process-arrow">→</div>
        <div className="process-step">
          <div className="step-number">4</div>
          <div className="step-content">
            <h4>On-chain Verify</h4>
            <p>Verify with FHE.checkSignatures</p>
          </div>
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading Vault Distribution Pro...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>VaultDist Pro</h1>
          <div className="tagline">FHE Content Distribution</div>
        </div>
        
        <nav className="main-nav">
          <button 
            className={`nav-btn ${activeTab === "vaults" ? "active" : ""}`}
            onClick={() => setActiveTab("vaults")}
          >
            Content Vaults
          </button>
          <button 
            className={`nav-btn ${activeTab === "stats" ? "active" : ""}`}
            onClick={() => setActiveTab("stats")}
          >
            Analytics
          </button>
          <button 
            className={`nav-btn ${activeTab === "history" ? "active" : ""}`}
            onClick={() => setActiveTab("history")}
          >
            History
          </button>
          <button 
            className={`nav-btn ${activeTab === "partners" ? "active" : ""}`}
            onClick={() => setActiveTab("partners")}
          >
            Partners
          </button>
        </nav>
        
        <div className="header-actions">
          <button 
            onClick={checkAvailability} 
            className="check-btn"
          >
            Check FHE
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
          >
            + New Vault
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> for FHE encryption/decryption
            </div>
          </div>
        </div>
      )}
      
      <div className="main-content">
        <div className="content-header">
          <h2>Privacy-First Content Distribution</h2>
          <p>Secure content vaults with fully homomorphic encryption</p>
        </div>
        
        {activeTab === "vaults" && (
          <>
            <div className="dashboard-section">
              {renderStats()}
              
              <div className="info-panel">
                <h3>FHE Encryption Flow</h3>
                {renderFHEProcess()}
              </div>
            </div>
            
            <div className="vaults-section">
              <div className="section-header">
                <h2>Content Vaults</h2>
                <div className="header-actions">
                  <button 
                    onClick={loadData} 
                    className="refresh-btn" 
                    disabled={isRefreshing}
                  >
                    {isRefreshing ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
              </div>
              
              <div className="vaults-grid">
                {vaults.length === 0 ? (
                  <div className="no-vaults">
                    <p>No content vaults found</p>
                    <button 
                      className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                      onClick={handleCreateClick}
                    >
                      {!isConnected ? "Connect to Create" : "Create First Vault"}
                    </button>
                  </div>
                ) : vaults.map((vault) => (
                  <div 
                    className={`vault-card ${vault.isVerified ? "verified" : ""}`} 
                    key={vault.id}
                    onClick={() => setSelectedVault(vault)}
                  >
                    <div className="vault-header">
                      <div className="vault-title">{vault.name}</div>
                      <div className={`vault-status ${vault.isVerified ? "verified" : "pending"}`}>
                        {vault.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                      </div>
                    </div>
                    <div className="vault-meta">
                      <span className="vault-category">{vault.category}</span>
                      <span>Revenue: ${vault.revenue.toLocaleString()}</span>
                    </div>
                    <div className="vault-data">
                      <div className="data-item">
                        <span>Creator:</span>
                        <strong>{vault.creator.substring(0, 6)}...{vault.creator.substring(38)}</strong>
                      </div>
                      <div className="data-item">
                        <span>Public Value:</span>
                        <strong>{vault.publicValue1}</strong>
                      </div>
                      <div className="data-item">
                        <span>Encrypted Value:</span>
                        <strong>{vault.isVerified ? vault.decryptedValue : "🔐 FHE Protected"}</strong>
                      </div>
                    </div>
                    <div className="vault-actions">
                      {!vault.isVerified && (
                        <button 
                          className={`decrypt-btn ${!isConnected ? 'disabled' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDecryptClick(vault.id);
                          }}
                          disabled={!isConnected || isDecrypting}
                        >
                          {isDecrypting ? "Decrypting..." : "Decrypt"}
                        </button>
                      )}
                      <button 
                        className="view-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedVault(vault);
                        }}
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
        
        {activeTab === "stats" && (
          <div className="analytics-section">
            <div className="section-header">
              <h2>Distribution Analytics</h2>
            </div>
            {renderStats()}
            {renderChart()}
            
            <div className="info-panel">
              <h3>Real-time Statistics</h3>
              <div className="stats-details">
                <div className="detail-item">
                  <span>Total Encrypted Values:</span>
                  <strong>{vaults.reduce((sum, v) => sum + (v.isVerified ? v.decryptedValue || 0 : 0), 0)}</strong>
                </div>
                <div className="detail-item">
                  <span>Average Content Value:</span>
                  <strong>${Math.round(stats.totalRevenue / Math.max(stats.totalVaults, 1))}</strong>
                </div>
                <div className="detail-item">
                  <span>Verification Rate:</span>
                  <strong>{stats.totalVaults > 0 ? Math.round((stats.verifiedContent / stats.totalVaults) * 100) : 0}%</strong>
                </div>
              </div>
            </div>
          </div>
        )}
        
        {activeTab === "history" && (
          <div className="history-section">
            <div className="section-header">
              <h2>Operation History</h2>
              <button onClick={() => setOperationHistory([])} className="clear-btn">
                Clear History
              </button>
            </div>
            <div className="history-list">
              {operationHistory.length === 0 ? (
                <div className="empty-history">
                  <p>No operations recorded</p>
                  <p>Perform actions to see history</p>
                </div>
              ) : (
                operationHistory.map((entry, index) => (
                  <div key={index} className="history-entry">
                    <div className="entry-time">{entry.split(']')[0]}]</div>
                    <div className="entry-action">{entry.split(']')[1]}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
        
        {activeTab === "partners" && (
          <div className="partners-section">
            <div className="section-header">
              <h2>Trusted Partners</h2>
            </div>
            <div className="partners-grid">
              {partners.map((partner, index) => (
                <div key={index} className="partner-card">
                  <div 
                    className="partner-logo"
                    style={{ backgroundColor: partner.color }}
                  >
                    {partner.logo}
                  </div>
                  <h3>{partner.name}</h3>
                  <p>FHE Integration Partner</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>Create Content Vault</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">×</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <strong>FHE Encryption</strong>
                <p>Content value encrypted with Zama FHE (Integer only)</p>
              </div>
              
              <div className="form-group">
                <label>Content Name *</label>
                <input 
                  type="text" 
                  value={newVaultData.name} 
                  onChange={(e) => setNewVaultData({...newVaultData, name: e.target.value})} 
                  placeholder="Enter content name..." 
                />
              </div>
              
              <div className="form-group">
                <label>Content Value (Integer) *</label>
                <input 
                  type="number" 
                  value={newVaultData.value} 
                  onChange={(e) => setNewVaultData({...newVaultData, value: e.target.value})} 
                  placeholder="Enter integer value..." 
                  step="1"
                  min="0"
                />
                <div className="input-note">FHE Encrypted Integer</div>
              </div>
              
              <div className="form-group">
                <label>Public Score (1-100) *</label>
                <input 
                  type="number" 
                  min="1" 
                  max="100" 
                  value={newVaultData.publicValue1} 
                  onChange={(e) => setNewVaultData({...newVaultData, publicValue1: e.target.value})} 
                  placeholder="Enter public score..." 
                />
                <div className="input-note">Public Data</div>
              </div>
              
              <div className="form-group">
                <label>Description</label>
                <textarea 
                  value={newVaultData.description} 
                  onChange={(e) => setNewVaultData({...newVaultData, description: e.target.value})} 
                  placeholder="Enter description..." 
                />
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createVault} 
                disabled={creatingVault || isEncrypting || !newVaultData.name || !newVaultData.value || !newVaultData.publicValue1} 
                className="submit-btn"
              >
                {creatingVault || isEncrypting ? "Creating..." : "Create Vault"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedVault && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>Vault Details</h2>
              <button onClick={() => setSelectedVault(null)} className="close-modal">×</button>
            </div>
            
            <div className="modal-body">
              <div className="vault-details">
                <div className="detail-row">
                  <span>Name:</span>
                  <strong>{selectedVault.name}</strong>
                </div>
                <div className="detail-row">
                  <span>Creator:</span>
                  <strong>{selectedVault.creator}</strong>
                </div>
                <div className="detail-row">
                  <span>Created:</span>
                  <strong>{new Date(selectedVault.timestamp * 1000).toLocaleString()}</strong>
                </div>
                <div className="detail-row">
                  <span>Public Score:</span>
                  <strong>{selectedVault.publicValue1}/100</strong>
                </div>
                <div className="detail-row">
                  <span>Category:</span>
                  <strong>{selectedVault.category}</strong>
                </div>
                <div className="detail-row">
                  <span>Estimated Revenue:</span>
                  <strong>${selectedVault.revenue.toLocaleString()}</strong>
                </div>
                
                <div className="encrypted-section">
                  <h3>Encrypted Content Value</h3>
                  <div className="encrypted-value">
                    {selectedVault.isVerified ? 
                      `${selectedVault.decryptedValue} (Verified)` : 
                      decryptedValues[selectedVault.id] !== undefined ?
                      `${decryptedValues[selectedVault.id]} (Decrypted)` :
                      "🔐 FHE Encrypted"
                    }
                  </div>
                  
                  {!isConnected ? (
                    <button className="decrypt-btn disabled">Connect to Decrypt</button>
                  ) : !isInitialized ? (
                    <button className="decrypt-btn disabled">Initializing FHE...</button>
                  ) : (
                    <button 
                      className={`decrypt-btn ${(selectedVault.isVerified || decryptedValues[selectedVault.id] !== undefined) ? 'verified' : ''}`}
                      onClick={() => handleDecryptClick(selectedVault.id)}
                      disabled={isDecrypting}
                    >
                      {isDecrypting ? "Decrypting..." : 
                       selectedVault.isVerified ? "Verified" :
                       decryptedValues[selectedVault.id] !== undefined ? "Re-decrypt" :
                       "Decrypt Value"}
                    </button>
                  )}
                </div>
                
                <div className="description-section">
                  <h3>Description</h3>
                  <p>{selectedVault.description}</p>
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setSelectedVault(null)} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">×</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;