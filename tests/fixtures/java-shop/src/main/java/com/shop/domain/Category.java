package com.shop.domain;

import jakarta.persistence.*;

@Entity
public class Category extends BaseEntity {
    @Column(nullable = false)
    private String label;
}
