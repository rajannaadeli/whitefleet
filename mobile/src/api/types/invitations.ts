/** GET /api/auth/invitation/:id — full detail for the pre-decision review screen. */
export interface InvitationReviewDesignation {
  name: string;
  details: string | null;
  documentRequirements: string[];
  trainingRequirements: string[];
}

export interface InvitationReviewCompany {
  id: string;
  name: string;
  logo: string | null;
  abn: string;
  suburb: string;
  preOnboardingDescription: string | null;
}

export interface InvitationReview {
  invitationId: number;
  inviteeFirstName: string | null;
  inviteeLastName: string | null;
  expiresAt: string | null;
  company: InvitationReviewCompany | null;
  designation: InvitationReviewDesignation | null;
}
