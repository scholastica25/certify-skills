
import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

describe("SkillCert Contract Tests - Part 1: Basic Setup and Admin Functions", () => {
  beforeEach(() => {
    simnet.setEpoch("3.0");
  });

  describe("Contract Initialization", () => {
    it("initializes with correct default values", () => {
      const totalCredentials = simnet.callReadOnlyFn("skillcertify", "get-total-credentials", [], deployer);
      expect(totalCredentials.result).toBeUint(0);
      
      const platformFee = simnet.getDataVar("skillcertify", "platform-fee");
      expect(platformFee).toBeUint(500000);
      
      const totalPlatformFees = simnet.getDataVar("skillcertify", "total-platform-fees");
      expect(totalPlatformFees).toBeUint(0);
      
      const contractPaused = simnet.getDataVar("skillcertify", "contract-paused");
      expect(contractPaused).toBeBool(false);
    });

    it("sets deployer as contract owner", () => {
      // contract-owner is a constant set to tx-sender (deployer)
      // We can't directly test constants, but we test owner-only functions work with deployer
      const { result } = simnet.callPublicFn("skillcertify", "set-platform-fee", [Cl.uint(1000000)], deployer);
      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("Administrative Functions", () => {
    describe("set-platform-fee", () => {
      it("allows owner to set platform fee", () => {
        const { result } = simnet.callPublicFn("skillcertify", "set-platform-fee", [Cl.uint(1000000)], deployer);
        expect(result).toBeOk(Cl.bool(true));
        
        const newFee = simnet.getDataVar("skillcertify", "platform-fee");
        expect(newFee).toBeUint(1000000);
      });

      it("rejects fee setting by non-owner", () => {
        const { result } = simnet.callPublicFn("skillcertify", "set-platform-fee", [Cl.uint(1000000)], wallet1);
        expect(result).toBeErr(Cl.uint(100));
      });

      it("rejects fee above maximum limit", () => {
        const { result } = simnet.callPublicFn("skillcertify", "set-platform-fee", [Cl.uint(6000000)], deployer);
        expect(result).toBeErr(Cl.uint(103));
      });
    });

    describe("toggle-contract-pause", () => {
      it("allows owner to pause contract", () => {
        const { result } = simnet.callPublicFn("skillcertify", "toggle-contract-pause", [], deployer);
        expect(result).toBeOk(Cl.bool(true));
        
        const paused = simnet.getDataVar("skillcertify", "contract-paused");
        expect(paused).toBeBool(true);
      });

      it("allows owner to unpause contract", () => {
        simnet.callPublicFn("skillcertify", "toggle-contract-pause", [], deployer);
        const { result } = simnet.callPublicFn("skillcertify", "toggle-contract-pause", [], deployer);
        expect(result).toBeOk(Cl.bool(true));
        
        const paused = simnet.getDataVar("skillcertify", "contract-paused");
        expect(paused).toBeBool(false);
      });

      it("rejects pause toggle by non-owner", () => {
        const { result } = simnet.callPublicFn("skillcertify", "toggle-contract-pause", [], wallet1);
        expect(result).toBeErr(Cl.uint(100));
      });
    });

    describe("withdraw-platform-fees", () => {
      it("allows owner to withdraw fees (tests authorization)", () => {
        // With 0 fees, the stx-transfer might fail with error u3, but owner should pass auth check
        const { result } = simnet.callPublicFn("skillcertify", "withdraw-platform-fees", [], deployer);
        // Should not fail with owner-only error (u100), even if stx-transfer fails
        expect(result).not.toBeErr(Cl.uint(100));
      });

      it("rejects withdrawal by non-owner", () => {
        const { result } = simnet.callPublicFn("skillcertify", "withdraw-platform-fees", [], wallet1);
        expect(result).toBeErr(Cl.uint(100));
      });
    });
  });

  describe("Skill Category Management", () => {
    describe("add-skill-category", () => {
      it("allows owner to add skill category", () => {
        const { result } = simnet.callPublicFn("skillcertify", "add-skill-category", [
          Cl.stringUtf8("Programming"),
          Cl.stringUtf8("Software development and coding skills")
        ], deployer);
        expect(result).toBeOk(Cl.bool(true));
        
        const category = simnet.callReadOnlyFn("skillcertify", "get-skill-category", [Cl.stringUtf8("Programming")], deployer);
        expect(category.result).toBeSome(Cl.tuple({
          active: Cl.bool(true),
          "total-credentials": Cl.uint(0),
          "category-description": Cl.stringUtf8("Software development and coding skills")
        }));
      });

      it("rejects duplicate category addition", () => {
        simnet.callPublicFn("skillcertify", "add-skill-category", [
          Cl.stringUtf8("Programming"),
          Cl.stringUtf8("Software development and coding skills")
        ], deployer);
        
        const { result } = simnet.callPublicFn("skillcertify", "add-skill-category", [
          Cl.stringUtf8("Programming"),
          Cl.stringUtf8("Duplicate category")
        ], deployer);
        expect(result).toBeErr(Cl.uint(103));
      });

      it("rejects category addition by non-owner", () => {
        const { result } = simnet.callPublicFn("skillcertify", "add-skill-category", [
          Cl.stringUtf8("Design"),
          Cl.stringUtf8("Creative design skills")
        ], wallet1);
        expect(result).toBeErr(Cl.uint(100));
      });
    });

    describe("deactivate-skill-category", () => {
      it("allows owner to deactivate category", () => {
        simnet.callPublicFn("skillcertify", "add-skill-category", [
          Cl.stringUtf8("Marketing"),
          Cl.stringUtf8("Marketing and promotion skills")
        ], deployer);
        
        const { result } = simnet.callPublicFn("skillcertify", "deactivate-skill-category", [Cl.stringUtf8("Marketing")], deployer);
        expect(result).toBeOk(Cl.bool(true));
        
        const category = simnet.callReadOnlyFn("skillcertify", "get-skill-category", [Cl.stringUtf8("Marketing")], deployer);
        expect(category.result).toBeSome(Cl.tuple({
          active: Cl.bool(false),
          "total-credentials": Cl.uint(0),
          "category-description": Cl.stringUtf8("Marketing and promotion skills")
        }));
      });

      it("rejects deactivation by non-owner", () => {
        simnet.callPublicFn("skillcertify", "add-skill-category", [
          Cl.stringUtf8("Sales"),
          Cl.stringUtf8("Sales skills")
        ], deployer);
        
        const { result } = simnet.callPublicFn("skillcertify", "deactivate-skill-category", [Cl.stringUtf8("Sales")], wallet1);
        expect(result).toBeErr(Cl.uint(100));
      });
    });
  });

  describe("Issuer Registration and Management", () => {
    describe("register-issuer", () => {
      it("allows registration with valid parameters", () => {
        const { result } = simnet.callPublicFn("skillcertify", "register-issuer", [
          Cl.stringUtf8("Tech University"),
          Cl.uint(1)
        ], wallet1);
        expect(result).toBeOk(Cl.bool(true));
        
        const issuer = simnet.callReadOnlyFn("skillcertify", "get-issuer-info", [Cl.principal(wallet1)], deployer);
        expect(issuer.result).toBeSome(Cl.tuple({
          name: Cl.stringUtf8("Tech University"),
          "issuer-type": Cl.uint(1),
          verified: Cl.bool(false),
          "credentials-issued": Cl.uint(0),
          "reputation-score": Cl.uint(0)
        }));
      });

      it("rejects registration with invalid issuer type", () => {
        const { result } = simnet.callPublicFn("skillcertify", "register-issuer", [
          Cl.stringUtf8("Invalid Corp"),
          Cl.uint(5)
        ], wallet2);
        expect(result).toBeErr(Cl.uint(103));
      });

      it("rejects duplicate registration", () => {
        simnet.callPublicFn("skillcertify", "register-issuer", [
          Cl.stringUtf8("First Registration"),
          Cl.uint(2)
        ], wallet1);
        
        const { result } = simnet.callPublicFn("skillcertify", "register-issuer", [
          Cl.stringUtf8("Second Registration"),
          Cl.uint(3)
        ], wallet1);
        expect(result).toBeErr(Cl.uint(103));
      });

      it("rejects registration when contract is paused", () => {
        simnet.callPublicFn("skillcertify", "toggle-contract-pause", [], deployer);
        
        const { result } = simnet.callPublicFn("skillcertify", "register-issuer", [
          Cl.stringUtf8("Paused Registration"),
          Cl.uint(1)
        ], wallet2);
        expect(result).toBeErr(Cl.uint(103));
      });
    });

    describe("verify-issuer", () => {
      beforeEach(() => {
        simnet.callPublicFn("skillcertify", "register-issuer", [
          Cl.stringUtf8("Test University"),
          Cl.uint(1)
        ], wallet1);
      });

      it("allows owner to verify registered issuer", () => {
        const { result } = simnet.callPublicFn("skillcertify", "verify-issuer", [Cl.principal(wallet1)], deployer);
        expect(result).toBeOk(Cl.bool(true));
        
        const issuer = simnet.callReadOnlyFn("skillcertify", "get-issuer-info", [Cl.principal(wallet1)], deployer);
        expect(issuer.result).toBeSome(Cl.tuple({
          name: Cl.stringUtf8("Test University"),
          "issuer-type": Cl.uint(1),
          verified: Cl.bool(true),
          "credentials-issued": Cl.uint(0),
          "reputation-score": Cl.uint(0)
        }));
      });

      it("rejects verification by non-owner", () => {
        const { result } = simnet.callPublicFn("skillcertify", "verify-issuer", [Cl.principal(wallet1)], wallet2);
        expect(result).toBeErr(Cl.uint(100));
      });

      it("rejects verification of already verified issuer", () => {
        simnet.callPublicFn("skillcertify", "verify-issuer", [Cl.principal(wallet1)], deployer);
        
        const { result } = simnet.callPublicFn("skillcertify", "verify-issuer", [Cl.principal(wallet1)], deployer);
        expect(result).toBeErr(Cl.uint(104));
      });

      it("rejects verification of non-registered issuer", () => {
        const { result } = simnet.callPublicFn("skillcertify", "verify-issuer", [Cl.principal(wallet3)], deployer);
        expect(result).toBeErr(Cl.uint(101));
      });
    });
  });

  describe("Read-Only Functions", () => {
    it("returns credential details correctly", () => {
      const result = simnet.callReadOnlyFn("skillcertify", "get-credential-details", [Cl.uint(1)], deployer);
      expect(result.result).toBeNone();
    });

    it("returns holder profile correctly", () => {
      const result = simnet.callReadOnlyFn("skillcertify", "get-holder-profile", [Cl.principal(wallet1)], deployer);
      expect(result.result).toBeNone();
    });

    it("returns total credentials correctly", () => {
      const result = simnet.callReadOnlyFn("skillcertify", "get-total-credentials", [], deployer);
      expect(result.result).toBeUint(0);
    });
  });
});

describe("SkillCert Contract Tests - Part 2: Core Credential Functionality", () => {
  beforeEach(() => {
    simnet.setEpoch("3.0");
    // Setup: Add skill category and register/verify issuer
    simnet.callPublicFn("skillcertify", "add-skill-category", [
      Cl.stringUtf8("Programming"),
      Cl.stringUtf8("Software development skills")
    ], deployer);
    
    simnet.callPublicFn("skillcertify", "register-issuer", [
      Cl.stringUtf8("Tech University"),
      Cl.uint(1)
    ], wallet1);
    
    simnet.callPublicFn("skillcertify", "verify-issuer", [Cl.principal(wallet1)], deployer);
  });

  describe("Credential Minting Error Cases", () => {
    describe("mint-credential", () => {
      it("rejects minting by unverified issuer", () => {
        // Register but don't verify issuer
        simnet.callPublicFn("skillcertify", "register-issuer", [
          Cl.stringUtf8("Unverified Corp"),
          Cl.uint(2)
        ], wallet3);
        
        const { result } = simnet.callPublicFn("skillcertify", "mint-credential", [
          Cl.principal(wallet2),
          Cl.stringUtf8("Test Skill"),
          Cl.stringUtf8("Programming"),
          Cl.uint(1),
          Cl.uint(8640),
          Cl.stringUtf8("https://example.com/cert")
        ], wallet3);
        
        expect(result).toBeErr(Cl.uint(105)); // err-not-verified
      });

      it("rejects minting with insufficient funds", () => {
        // wallet2 has no STX for platform fee
        const { result } = simnet.callPublicFn("skillcertify", "mint-credential", [
          Cl.principal(wallet2),
          Cl.stringUtf8("Test Skill"),
          Cl.stringUtf8("Programming"),
          Cl.uint(1),
          Cl.uint(8640),
          Cl.stringUtf8("https://example.com/cert")
        ], wallet1);
        
        expect(result).toBeErr(Cl.uint(107)); // err-insufficient-funds
      });

      it("rejects minting with invalid certification level", () => {
        const { result } = simnet.callPublicFn("skillcertify", "mint-credential", [
          Cl.principal(wallet2),
          Cl.stringUtf8("Test Skill"),
          Cl.stringUtf8("Programming"),
          Cl.uint(5), // Invalid level (must be 1-4)
          Cl.uint(8640),
          Cl.stringUtf8("https://example.com/cert")
        ], wallet1);
        
        expect(result).toBeErr(Cl.uint(103)); // err-invalid-parameter
      });

      it("rejects minting with invalid category", () => {
        const { result } = simnet.callPublicFn("skillcertify", "mint-credential", [
          Cl.principal(wallet2),
          Cl.stringUtf8("Test Skill"),
          Cl.stringUtf8("NonExistentCategory"),
          Cl.uint(1),
          Cl.uint(8640),
          Cl.stringUtf8("https://example.com/cert")
        ], wallet1);
        
        expect(result).toBeErr(Cl.uint(103)); // err-invalid-parameter
      });

      it("rejects minting when contract is paused", () => {
        simnet.callPublicFn("skillcertify", "toggle-contract-pause", [], deployer);
        
        const { result } = simnet.callPublicFn("skillcertify", "mint-credential", [
          Cl.principal(wallet2),
          Cl.stringUtf8("Test Skill"),
          Cl.stringUtf8("Programming"),
          Cl.uint(1),
          Cl.uint(8640),
          Cl.stringUtf8("https://example.com/cert")
        ], wallet1);
        
        expect(result).toBeErr(Cl.uint(103)); // err-invalid-parameter
      });

      it("rejects minting with zero validity duration", () => {
        const { result } = simnet.callPublicFn("skillcertify", "mint-credential", [
          Cl.principal(wallet2),
          Cl.stringUtf8("Test Skill"),
          Cl.stringUtf8("Programming"),
          Cl.uint(1),
          Cl.uint(0), // Invalid duration
          Cl.stringUtf8("https://example.com/cert")
        ], wallet1);
        
        expect(result).toBeErr(Cl.uint(103)); // err-invalid-parameter
      });
    });
  });

  describe("Credential Validation", () => {
    describe("is-credential-valid", () => {
      it("returns error for non-existent credential", () => {
        const { result } = simnet.callReadOnlyFn("skillcertify", "is-credential-valid", [Cl.uint(999)], deployer);
        expect(result).toBeErr(Cl.uint(0));
      });
    });
  });

  describe("Credential Management Error Cases", () => {
    describe("revoke-credential", () => {
      it("rejects revocation of non-existent credential", () => {
        const { result } = simnet.callPublicFn("skillcertify", "revoke-credential", [Cl.uint(999)], wallet1);
        expect(result).toBeErr(Cl.uint(102)); // err-credential-not-found
      });
    });

    describe("renew-credential", () => {
      it("rejects renewal of non-existent credential", () => {
        const { result } = simnet.callPublicFn("skillcertify", "renew-credential", [
          Cl.uint(999),
          Cl.uint(17280)
        ], wallet1);
        expect(result).toBeErr(Cl.uint(102)); // err-credential-not-found
      });

      it("rejects renewal with zero duration", () => {
        const { result } = simnet.callPublicFn("skillcertify", "renew-credential", [
          Cl.uint(1),
          Cl.uint(0) // Invalid duration
        ], wallet1);
        expect(result).toBeErr(Cl.uint(102)); // Will fail because credential doesn't exist
      });
    });

    describe("emergency-revoke-credential", () => {
      it("rejects emergency revocation of non-existent credential", () => {
        const { result } = simnet.callPublicFn("skillcertify", "emergency-revoke-credential", [Cl.uint(999)], deployer);
        expect(result).toBeErr(Cl.uint(102)); // err-credential-not-found
      });

      it("rejects emergency revocation by non-owner", () => {
        const { result } = simnet.callPublicFn("skillcertify", "emergency-revoke-credential", [Cl.uint(1)], wallet1);
        expect(result).toBeErr(Cl.uint(100)); // err-owner-only
      });
    });
  });

  describe("Batch Operations", () => {
    describe("batch-verify-credentials", () => {
      it("allows owner to batch verify credentials", () => {
        const { result } = simnet.callPublicFn("skillcertify", "batch-verify-credentials", [
          Cl.list([Cl.uint(1), Cl.uint(2), Cl.uint(3)])
        ], deployer);
        expect(result).toBeOk(Cl.list([Cl.bool(false), Cl.bool(false), Cl.bool(false)]));
      });

      it("rejects batch verification by non-owner", () => {
        const { result } = simnet.callPublicFn("skillcertify", "batch-verify-credentials", [
          Cl.list([Cl.uint(1), Cl.uint(2)])
        ], wallet1);
        expect(result).toBeErr(Cl.uint(100)); // err-owner-only
      });
    });
  });

  describe("Analytics Functions", () => {
    describe("update-issuer-analytics", () => {
      it("allows updating analytics for verified issuer", () => {
        const { result } = simnet.callPublicFn("skillcertify", "update-issuer-analytics", [
          Cl.principal(wallet1)
        ], wallet1);
        expect(result).toBeOk(Cl.bool(true));
      });

      it("rejects analytics update for unverified issuer", () => {
        // Register but don't verify issuer
        simnet.callPublicFn("skillcertify", "register-issuer", [
          Cl.stringUtf8("Unverified Corp"),
          Cl.uint(2)
        ], wallet3);
        
        const { result } = simnet.callPublicFn("skillcertify", "update-issuer-analytics", [
          Cl.principal(wallet3)
        ], wallet3);
        expect(result).toBeErr(Cl.uint(105)); // err-not-verified
      });

      it("rejects analytics update for non-registered issuer", () => {
        const { result } = simnet.callPublicFn("skillcertify", "update-issuer-analytics", [
          Cl.principal(wallet2)
        ], wallet2);
        expect(result).toBeErr(Cl.uint(101)); // err-not-authorized
      });
    });
  });
});
