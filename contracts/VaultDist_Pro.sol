pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract VaultDist_Pro is ZamaEthereumConfig {
    
    struct DistributionData {
        string contentId;                    
        euint32 encryptedValue;        
        uint256 publicValue1;          
        uint256 publicValue2;          
        string description;            
        address creator;               
        uint256 timestamp;             
        uint32 decryptedValue; 
        bool isVerified; 
    }
    

    mapping(string => DistributionData) public distributionData;
    
    string[] public contentIds;
    
    event DistributionDataCreated(string indexed contentId, address indexed creator);
    event DecryptionVerified(string indexed contentId, uint32 decryptedValue);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createDistributionData(
        string calldata contentId,
        string calldata name,
        externalEuint32 encryptedValue,
        bytes calldata inputProof,
        uint256 publicValue1,
        uint256 publicValue2,
        string calldata description
    ) external {
        require(bytes(distributionData[contentId].contentId).length == 0, "Distribution data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedValue, inputProof)), "Invalid encrypted input");
        
        distributionData[contentId] = DistributionData({
            contentId: name,
            encryptedValue: FHE.fromExternal(encryptedValue, inputProof),
            publicValue1: publicValue1,
            publicValue2: publicValue2,
            description: description,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedValue: 0,
            isVerified: false
        });
        
        FHE.allowThis(distributionData[contentId].encryptedValue);
        
        FHE.makePubliclyDecryptable(distributionData[contentId].encryptedValue);
        
        contentIds.push(contentId);
        
        emit DistributionDataCreated(contentId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata contentId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(distributionData[contentId].contentId).length > 0, "Distribution data does not exist");
        require(!distributionData[contentId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(distributionData[contentId].encryptedValue);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        distributionData[contentId].decryptedValue = decodedValue;
        distributionData[contentId].isVerified = true;
        
        emit DecryptionVerified(contentId, decodedValue);
    }
    
    function getEncryptedValue(string calldata contentId) external view returns (euint32) {
        require(bytes(distributionData[contentId].contentId).length > 0, "Distribution data does not exist");
        return distributionData[contentId].encryptedValue;
    }
    
    function getDistributionData(string calldata contentId) external view returns (
        string memory name,
        uint256 publicValue1,
        uint256 publicValue2,
        string memory description,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedValue
    ) {
        require(bytes(distributionData[contentId].contentId).length > 0, "Distribution data does not exist");
        DistributionData storage data = distributionData[contentId];
        
        return (
            data.contentId,
            data.publicValue1,
            data.publicValue2,
            data.description,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedValue
        );
    }
    
    function getAllContentIds() external view returns (string[] memory) {
        return contentIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}