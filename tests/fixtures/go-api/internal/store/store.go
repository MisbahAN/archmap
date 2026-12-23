package store

import "gorm.io/gorm"

type User struct {
	gorm.Model
	Email string `gorm:"uniqueIndex"`
	Posts []Post
}

type Post struct {
	ID     uint `gorm:"primaryKey"`
	Title  string
	Note   *string
	UserID uint
	Author User `gorm:"foreignKey:UserID"`
}

func RemoveUser() {}

func (u User) Display() string { return u.Email }
