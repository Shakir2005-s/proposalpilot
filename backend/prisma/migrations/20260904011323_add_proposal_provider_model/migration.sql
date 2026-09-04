-- DropIndex
DROP INDEX "Proposal_analysisId_key";

-- CreateIndex
CREATE INDEX "Proposal_analysisId_idx" ON "Proposal"("analysisId");
