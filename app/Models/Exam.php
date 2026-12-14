<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Global list of lab tests and imaging exams (OR-06). */
class Exam extends Model
{
    protected $table = 'exam_catalog';

    protected $guarded = ['id'];
}
