<?php

header('Content-Type: application/json; charset=utf-8');

$callback = $_GET['callback'] ?? '';
$response = ['status' => 'OK'];

if ($callback !== '') {
    echo $callback . '(' . json_encode($response) . ');';
} else {
    echo json_encode($response);
}
