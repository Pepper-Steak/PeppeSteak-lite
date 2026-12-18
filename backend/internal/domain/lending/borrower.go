package lending

// UserID は個人の借り手を識別する。
type UserID string

// Borrower は貸出の借り手への参照である。初期版の借り手は個人だけで、組織は後の版で足す。
type Borrower struct {
	userID UserID
}

// NewBorrower は空でない利用者の ID から借り手を作る。
func NewBorrower(userID UserID) (Borrower, error) {
	if userID == "" {
		return Borrower{}, ErrInvalidBorrower
	}

	return Borrower{userID: userID}, nil
}

// UserID は借り手の利用者の ID を返す。
func (b Borrower) UserID() UserID {
	return b.userID
}

// ID は API で使う借り手の ID を返す。
func (b Borrower) ID() string {
	return string(b.userID)
}
