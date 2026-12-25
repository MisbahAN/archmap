package com.shop.domain;

import jakarta.persistence.*;

@MappedSuperclass
public abstract class BaseEntity {
    @Id
    private Long id;

    @Column(nullable = false)
    private String createdBy;
}
